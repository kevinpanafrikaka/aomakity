import { collectedPublic, type AuthedUser, type Env } from "./types";
import { attachStats } from "./stats";
import { attachProjectStats } from "./project-stats";
import { attachPlannedStats } from "./planned-stats";

// Données tirées des avis écartés (30/09/2026, migration 023) : résultats d'attribution et marchés prévus.
const PAGE_SIZE = 20;

function page(url: URL): { page: number; offset: number } {
  const p = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  return { page: p, offset: (p - 1) * PAGE_SIZE };
}

function likeParam(url: URL): string | null {
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  return q ? `%${q}%` : null;
}

// Liste séparée par des virgules (ex. prefSectors), comme listParam de list.ts (08/10/2026, tri par pertinence
// d'AOM Projets/Radar).
function listParam(url: URL, name: string, max = 20): string[] {
  return (url.searchParams.get(name) ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0)
    .slice(0, max);
}

// Résultats : marchés attribués (qui a gagné, chez quel acheteur, pour quel montant).
// Regroupés par avis (06/10/2026) : un avis à plusieurs lots (lot_label) est un seul marché avec plusieurs
// gagnants, pas N cartes identiques — la pagination compte des avis, pas des lignes de la table awards.
export async function listAwards(env: Env, url: URL, auth: AuthedUser | null, admin = false): Promise<Response> {
  const { page: p, offset } = page(url);
  const conditions = ["a.winner IS NOT NULL", "a.duplicate_of IS NULL"];
  // AOM Awards vierge (24/12/2026, décision de Kevin) : les attributions collectées ne sont lisibles que par l'admin,
  // en attendant les résultats publiés par les émetteurs sur AOMakity. Même forme de réponse, listes vides.
  if (!admin && !collectedPublic(env)) conditions.push("0");
  const bindings: unknown[] = [];
  const q = likeParam(url);
  if (q) {
    conditions.push("(a.winner LIKE ? OR a.buyer LIKE ? OR a.object LIKE ?)");
    bindings.push(q, q, q);
  }
  const sector = url.searchParams.get("sector");
  if (sector) {
    conditions.push("a.sector = ?");
    bindings.push(sector);
  }
  const where = conditions.join(" AND ");

  // Tuiles cliquables de la carte d'en-tête (07/10/2026, demande de Kevin) : « Derniers 30 jours » et « Provisoires »
  // filtrent la liste en plus de q/secteur, mais les compteurs des tuiles eux-mêmes restent sur l'ensemble q/secteur
  // (comme les tuiles de Favoris) pour que l'utilisateur voie toujours le total de chaque catégorie. La fenêtre de
  // 7 jours (« cette semaine ») affichait souvent 0 ou 1 : remplacée par 30 jours, plus parlante.
  const tile = url.searchParams.get("tile");
  const listConditions = [...conditions];
  if (tile === "recent") listConditions.push("COALESCE(a.awarded_at, t.published_at) >= date('now', '-30 days')");
  else if (tile === "provisional") listConditions.push("a.provisional = 1");
  const listWhere = listConditions.join(" AND ");

  // Tri « Plus gros montants » (08/10/2026, demande de Kevin) : somme des lots du marché, tous gagnants confondus.
  // Limite assumée (non résolue) : les montants sont en GNF/USD/EUR mêlés sans conversion, donc ce tri compare des
  // devises différentes brutalement — à corriger avec un taux de change si ça devient gênant en usage réel.
  const sortByAmount = url.searchParams.get("sort") === "amount";
  const orderBy = sortByAmount ? "(sort_amount IS NULL) ASC, sort_amount DESC, a.notice_id DESC" : "sort_date DESC, a.notice_id DESC";

  const [noticeIds, count, stats, sectorCounts] = await Promise.all([
    env.DB.prepare(
      `SELECT a.notice_id AS notice_id, MAX(COALESCE(a.awarded_at, t.published_at)) AS sort_date, SUM(a.amount) AS sort_amount
       FROM awards a JOIN tenders t ON t.id = a.notice_id
       WHERE ${listWhere}
       GROUP BY a.notice_id
       ORDER BY ${orderBy} LIMIT ? OFFSET ?`
    )
      .bind(...bindings, PAGE_SIZE, offset)
      .all<{ notice_id: string }>(),
    env.DB.prepare(`SELECT COUNT(DISTINCT a.notice_id) AS total FROM awards a JOIN tenders t ON t.id = a.notice_id WHERE ${listWhere}`)
      .bind(...bindings)
      .first<{ total: number }>(),
    // Compteurs exacts de la carte d'en-tête (pas une estimation sur la page chargée), sur q/secteur seulement
    // (pas la tuile active) : lots et entreprises gagnantes distinctes, « derniers 30 jours » et « provisoires »
    // (06-07/10/2026).
    env.DB.prepare(
      `SELECT COUNT(DISTINCT a.notice_id) AS total, COUNT(*) AS lots, COUNT(DISTINCT a.winner) AS firms,
              COUNT(DISTINCT CASE WHEN COALESCE(a.awarded_at, t.published_at) >= date('now', '-30 days') THEN a.notice_id END) AS last30,
              COUNT(DISTINCT CASE WHEN a.provisional = 1 THEN a.notice_id END) AS provisional
       FROM awards a JOIN tenders t ON t.id = a.notice_id WHERE ${where}`
    )
      .bind(...bindings)
      .first<{ total: number; lots: number; firms: number; last30: number; provisional: number }>(),
    // Compteur par secteur pour les pastilles de la carte (08/10/2026, demande de Kevin) : sur q seul (pas le
    // secteur lui-même, pas la tuile), pour que chaque pastille affiche son propre total sans dépendre de l'état
    // des autres filtres — même principe que stats ci-dessus.
    env.DB.prepare(
      `SELECT a.sector AS sector, COUNT(DISTINCT a.notice_id) AS n
       FROM awards a JOIN tenders t ON t.id = a.notice_id
       WHERE a.winner IS NOT NULL AND a.duplicate_of IS NULL ${q ? "AND (a.winner LIKE ? OR a.buyer LIKE ? OR a.object LIKE ?)" : ""} AND a.sector IS NOT NULL
       GROUP BY a.sector`
    )
      .bind(...(q ? [q, q, q] : []))
      .all<{ sector: string; n: number }>(),
  ]);

  const pagination = { page: p, pageSize: PAGE_SIZE, total: count?.total ?? 0 };
  // « total » distinct de pagination.total : celui-ci suit la tuile active (sert au fil et au « reste N »), alors
  // que stats.total reste sur q/secteur seul, pour que la tuile « Marchés attribués » affiche toujours l'ensemble
  // de l'historique même quand une autre tuile (ex. « 30 derniers jours ») est active (08/10/2026, bug signalé par
  // Kevin : les deux tuiles affichaient le même chiffre car la carte utilisait pagination.total pour les deux).
  const statsOut = { total: stats?.total ?? 0, lots: stats?.lots ?? 0, firms: stats?.firms ?? 0, last30: stats?.last30 ?? 0, provisional: stats?.provisional ?? 0 };
  const sectors = sectorCounts.results.map((r) => ({ sector: r.sector, n: r.n }));
  const ids = noticeIds.results.map((r) => r.notice_id);
  if (ids.length === 0) return Response.json({ ok: true, awards: [], pagination, stats: statsOut, sectors });

  const placeholders = ids.map(() => "?").join(",");
  const lotRows = await env.DB.prepare(
    `SELECT a.id, a.notice_id, a.buyer, a.object, a.winner, a.amount, a.currency, a.awarded_at, a.provisional, a.sector, a.tender_id,
            NULLIF(a.lot_label, '') AS lot_label,
            t.title AS notice_title, t.source_url AS source_url, t.source AS source, t.published_at AS published_at,
            t.pdf_url AS pdf_url, CASE WHEN t.image_keys IS NULL THEN 0 ELSE json_array_length(t.image_keys) END AS image_count,
            (SELECT f.slug FROM firms f WHERE f.id = a.firm_id AND f.profile_public = 1) AS firm_slug,
            (SELECT f.name FROM firms f WHERE f.id = a.firm_id AND f.profile_public = 1) AS firm_name,
            (SELECT b.slug FROM buyers b WHERE b.id = t.buyer_id AND b.profile_public = 1) AS buyer_slug
     FROM awards a JOIN tenders t ON t.id = a.notice_id
     WHERE a.notice_id IN (${placeholders}) AND a.winner IS NOT NULL AND a.duplicate_of IS NULL
     ORDER BY a.id ASC`
  )
    .bind(...ids)
    .all<{
      id: number; notice_id: string; buyer: string | null; object: string; winner: string; amount: number | null; currency: string | null;
      awarded_at: string | null; provisional: number; sector: string | null; tender_id: string | null; lot_label: string | null;
      notice_title: string; source_url: string | null; source: string; published_at: string | null; firm_slug: string | null; firm_name: string | null;
      pdf_url: string | null; image_count: number; buyer_slug: string | null;
    }>();

  const byNotice = new Map<string, (typeof lotRows.results)[number][]>();
  for (const row of lotRows.results) {
    const list = byNotice.get(row.notice_id) ?? [];
    list.push(row);
    byNotice.set(row.notice_id, list);
  }

  const awards = ids
    .map((id) => {
      const lots = byNotice.get(id);
      if (!lots || lots.length === 0) return null;
      const head = lots[0]!;
      return {
        notice_id: id,
        object: head.notice_title,
        buyer: head.buyer,
        buyer_slug: head.buyer_slug,
        sector: head.sector,
        provisional: head.provisional,
        tender_id: head.tender_id,
        source_url: head.source_url,
        source: head.source,
        published_at: head.published_at,
        pdf_url: head.pdf_url,
        image_count: head.image_count,
        awarded_at: lots.map((l) => l.awarded_at).find((d) => d) ?? null,
        lots: lots.map((l) => ({
          id: l.id,
          lot_label: l.lot_label,
          winner: l.firm_name ?? l.winner,
          firm_slug: l.firm_slug,
          amount: l.amount,
          currency: l.currency,
          awarded_at: l.awarded_at,
        })),
      };
    })
    .filter((a): a is NonNullable<typeof a> => a !== null);

  // Stats d'interaction (vues/téléchargements/partages/clics/enregistré) : notice_id = tenders.id, mêmes compteurs
  // que sur les cartes AO (07/10/2026, demande de Kevin de reprendre le design du fil).
  const withStats = await attachStats(
    env,
    awards.map((a) => ({ ...a, id: a.notice_id })),
    auth
  );

  return Response.json({ ok: true, awards: withStats, pagination, stats: statsOut, sectors });
}

// À venir : marchés que les acheteurs prévoient de lancer (plans de passation).
// Tuiles cliquables et pastilles de secteur de la carte d'en-tête d'AOM Radar (08/10/2026, demande de Kevin :
// « réfère-toi des autres onglets et du style de leurs cartes »), même mécanique qu'AOM Awards/Projets : chaque
// compteur ignore son propre filtre mais respecte les autres, pour que les tuiles et pastilles affichent toujours
// leur propre total plutôt que de dépendre de l'état des autres filtres.
export async function listPlanned(env: Env, url: URL, auth: AuthedUser | null): Promise<Response> {
  const { page: p, offset } = page(url);
  const includePast = url.searchParams.get("includePast") === "1";
  // Les marchés sans date de dépôt connue ne sont plus affichés du tout (09/10/2026, décision de Kevin : « pour ne
  // pas polluer AOMakity ») : sur les 222 marchés crédibles d'avant ce changement, 180 n'avaient jamais de date
  // (surtout des lignes ARMP en méthode DC — achat direct/simplifié, qui n'a pas de période de soumission à
  // planifier), donc peu actionnables. Les lignes restent collectées normalement (rien perdu en base), seulement
  // masquées ici — réversible en retirant `pp.deadline_at IS NOT NULL` ci-dessous.
  // Les marchés dont la date limite prévue est dépassée, OU trop proche pour être crédible, restent masqués par
  // défaut (08/10/2026, demande de Kevin après avoir repéré un plan dont le dépôt « prévu aujourd'hui » ne
  // correspondait à aucun AO réel publié) : un AO réel sort toujours plusieurs semaines avant sa date limite de
  // dépôt, donc une prévision de plan à moins de 30 jours sans AO déjà vu est presque certainement une date de PPM
  // jamais mise à jour, pas un marché réellement imminent. includePast=1 les remontre (dépassées et trop proches),
  // mais pas les marchés sans date du tout, qui restent exclus dans tous les cas.
  // Borne à 90 jours en arrière (09/10/2026, bug repéré par Kevin : la case cochée affichait 4593 marchés au lieu
  // d'une poignée, car rien ne limitait jusqu'où remonter dans l'historique — vérifié : 63 % de ces 4593 avaient
  // une date limite dépassée depuis plus de 90 jours, certaines depuis plus d'un an). La case sert à revoir des
  // dates récemment passées ou trop proches pour être fiables, pas à rouvrir tout l'historique collecté.
  const qCond = includePast
    ? ["pp.deadline_at IS NOT NULL", "pp.deadline_at >= date('now', '-90 days')"]
    : ["pp.deadline_at IS NOT NULL", "pp.deadline_at >= date('now', '+30 days')"];
  const qBindings: unknown[] = [];
  const q = likeParam(url);
  if (q) {
    qCond.push("(pp.object LIKE ? OR pp.buyer LIKE ?)");
    qBindings.push(q, q);
  }

  const sector = url.searchParams.get("sector");
  const type = url.searchParams.get("procurementType");
  // Secteurs/types suivis du profil (09/10/2026, tuile « Pour toi » de la carte d'en-tête, même principe
  // qu'AOM Projets) : lus ici, hors du bloc sort === "relevance" ci-dessous, pour que le compteur de la tuile
  // reste juste même quand un autre tri est choisi dans le menu « Trier ».
  const prefSectorsForTile = listParam(url, "prefSectors");
  const prefTypesForTile = listParam(url, "prefProcurementTypes");

  // Tri par pertinence (08/10/2026, demande de Kevin : « applique le mécanisme d'Appels d'offres à Projets et
  // Radar »), même principe et mêmes poids que tenders/list.ts : profil (secteur + nature du marché, pas de
  // région — jamais extraite pour un plan de passation), source suivie (+3, via source_follows comme pour les AO),
  // dépôt proche (+3 dans 3 jours, +1,5 dans 7 — ne joue en pratique que si « Afficher aussi… » est coché, le
  // filtre par défaut exclut déjà tout ce qui est à moins de 30 jours), fraîcheur (+2/+1, pp.created_at — fiable ici,
  // contrairement à dev_projects.updated_at, vérifié : les dates varient vraiment d'un lot à l'autre), vues 7 jours
  // (planned_events, +0,5/vue, plafonné à 2).
  let orderBy =
    "CASE WHEN pp.deadline_at >= date('now') THEN 0 WHEN pp.deadline_at IS NULL THEN 1 ELSE 2 END, CASE WHEN pp.deadline_at >= date('now') THEN pp.deadline_at END ASC, pp.deadline_at DESC, pp.id DESC";
  let orderBindings: unknown[] = [];
  const radarSortParam = url.searchParams.get("sort");
  // Menu « Trier » (09/10/2026, demande de Kevin : même ingéniosité qu'AOM Projets). « Récents » est possible ici
  // (contrairement à Projets) : pp.created_at varie vraiment d'un lot à l'autre, vérifié plus haut. Pas de tri par
  // montant : estimated_amount n'est renseigné que sur 5 lignes sur 222 (vérifié le 09/10/2026), un tri dessus
  // serait presque entièrement des valeurs nulles.
  if (radarSortParam === "deadline") {
    orderBy = "CASE WHEN pp.deadline_at IS NULL THEN 1 ELSE 0 END, pp.deadline_at ASC, pp.id DESC";
  } else if (radarSortParam === "recent") {
    orderBy = "pp.created_at DESC, pp.id DESC";
  } else if (radarSortParam === "popular") {
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    orderBy = "(SELECT COUNT(*) FROM planned_events e WHERE e.planned_id = pp.id AND e.kind = 'view' AND e.day >= ?) DESC, pp.id DESC";
    orderBindings = [weekAgo];
  } else if (radarSortParam === "relevance") {
    const prefSectors = prefSectorsForTile;
    const prefTypes = prefTypesForTile;
    const followed = auth
      ? (await env.DB.prepare(`SELECT source_id FROM source_follows WHERE user_id = ?`).bind(auth.userId).all<{ source_id: string }>()).results.map((r) => r.source_id)
      : [];
    const followedMarks = followed.map(() => "?").join(",");
    const followedScore = followed.length > 0 ? `(CASE WHEN pp.source_id IN (${followedMarks}) THEN 3 ELSE 0 END)` : "0";
    const inList = (column: string, values: string[]) => (values.length > 0 ? `(${column} IN (${values.map(() => "?").join(",")}))` : "1");
    const profileMatch = `(CASE WHEN ${inList("pp.sector", prefSectors)} AND ${inList("pp.procurement_type", prefTypes)} THEN 1 ELSE 0 END) DESC,`;
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    orderBy = `${profileMatch}
      ${followedScore}
      + (CASE WHEN pp.deadline_at IS NOT NULL AND date(pp.deadline_at) BETWEEN date('now') AND date('now', '+3 days') THEN 3
              WHEN pp.deadline_at IS NOT NULL AND date(pp.deadline_at) BETWEEN date('now') AND date('now', '+7 days') THEN 1.5 ELSE 0 END)
      + (CASE WHEN date(pp.created_at) >= date('now', '-3 days') THEN 2 WHEN date(pp.created_at) >= date('now', '-7 days') THEN 1 ELSE 0 END)
      + MIN(2, 0.5 * (SELECT COUNT(*) FROM planned_events e WHERE e.planned_id = pp.id AND e.kind = 'view' AND e.day >= ?))
      DESC, pp.id DESC`;
    orderBindings = [...prefSectors, ...prefTypes, ...followed, weekAgo];
  }

  // « where » : tous les filtres actifs — sert aux stats de la carte et à la pagination de la liste. Plus de filtre
  // par tuile depuis le 09/10/2026 (dated/nodate retirées, voir plus bas) : listWhere = where.
  const whereCond = [...qCond];
  const whereBindings = [...qBindings];
  if (sector) {
    whereCond.push("pp.sector = ?");
    whereBindings.push(sector);
  }
  if (type) {
    whereCond.push("pp.procurement_type = ?");
    whereBindings.push(type);
  }
  const where = whereCond.join(" AND ");
  const listWhere = where;
  const listBindings = whereBindings;

  // Secteurs : tous les filtres sauf le secteur lui-même, pour que chaque pastille garde son propre total.
  const sectorCond = [...qCond];
  const sectorBindings = [...qBindings];
  if (type) {
    sectorCond.push("pp.procurement_type = ?");
    sectorBindings.push(type);
  }
  const sectorWhere = sectorCond.join(" AND ");

  // COALESCE(pp.source_url, t.source_url) (09/10/2026, demande de Kevin) : les plans ARMP (lus en bloc depuis un
  // seul PDF/Excel par ligne, enrichment/notice.ts planFromContainer) n'ont jamais eu de source_url propre — le
  // lien existe mais seulement sur le tender d'origine (tenders.source_url, le PDF entier). Plusieurs lignes du
  // même plan partagent donc le même lien (normal, c'est le même document) ; les plans Telemo ont déjà leur propre
  // source_url par ligne, la jointure ne change rien pour eux.
  const [rows, count, stats, sectors] = await Promise.all([
    env.DB.prepare(
      `SELECT pp.id, pp.buyer, pp.object, pp.procurement_type, pp.sector, pp.planned_period, pp.estimated_amount,
              pp.external_ref AS reference, pp.method, pp.deadline_at, pp.award_at, pp.sign_at, pp.start_at, pp.source_id,
              COALESCE(pp.source_url, t.source_url) AS source_url, pp.created_at,
              CASE WHEN b.profile_public = 1 THEN b.slug END AS buyer_slug
       FROM planned_procurements pp
       LEFT JOIN buyers b ON b.id = pp.buyer_id
       LEFT JOIN tenders t ON t.id = pp.notice_id
       WHERE ${listWhere}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`
    )
      .bind(...listBindings, ...orderBindings, PAGE_SIZE, offset)
      .all<{ id: number }>(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM planned_procurements pp WHERE ${listWhere}`).bind(...listBindings).first<{ total: number }>(),
    env.DB.prepare(
      `SELECT COUNT(*) AS total,
              COUNT(CASE WHEN ${prefSectorsForTile.length > 0 ? `pp.sector IN (${prefSectorsForTile.map(() => "?").join(",")})` : "1"}
                          AND ${prefTypesForTile.length > 0 ? `pp.procurement_type IN (${prefTypesForTile.map(() => "?").join(",")})` : "1"}
                     THEN 1 END) AS profile_match
       FROM planned_procurements pp WHERE ${where}`
    )
      .bind(...whereBindings, ...prefSectorsForTile, ...prefTypesForTile)
      .first<{ total: number; profile_match: number }>(),
    env.DB.prepare(`SELECT pp.sector AS sector, COUNT(*) AS n FROM planned_procurements pp WHERE pp.sector IS NOT NULL AND ${sectorWhere} GROUP BY pp.sector`)
      .bind(...sectorBindings)
      .all<{ sector: string; n: number }>(),
  ]);

  const planned = await attachPlannedStats(env, rows.results, auth);

  return Response.json({
    ok: true,
    planned,
    pagination: { page: p, pageSize: PAGE_SIZE, total: count?.total ?? 0 },
    stats: { total: stats?.total ?? 0, profileMatch: stats?.profile_match ?? 0 },
    sectors: sectors.results.map((r) => ({ sector: r.sector, n: r.n })),
  });
}

// Projets de développement (02/10/2026, migration 049) : projets de l'ONU et des grands bailleurs en Guinée (données ouvertes IATI).
// Tuiles « À venir »/« En cours » et compteurs secteur/organisme qui respectent la recherche (08/10/2026, demande de
// Kevin, même principe que la refonte d'AOM Awards) : chaque compteur ignore son propre filtre (pour ne pas se
// mettre lui-même à zéro) et la tuile active, mais respecte les autres filtres — y compris la recherche texte, que
// l'ancienne version ignorait complètement (bug relevé par Kevin après la revue d'AOM Awards).
export async function listProjects(env: Env, url: URL, auth: AuthedUser | null): Promise<Response> {
  const { page: p, offset } = page(url);
  const includePast = url.searchParams.get("all") === "1";
  const qCond = ["(end_at IS NULL OR end_at >= date('now', '-180 days'))"];
  const qBindings: unknown[] = [];
  const q = likeParam(url);
  if (q) {
    qCond.push("(title LIKE ? OR dev_projects.description LIKE ? OR title_fr LIKE ? OR description_fr LIKE ? OR publisher LIKE ?)");
    qBindings.push(q, q, q, q, q);
  }
  // Par défaut : les projets en cours ou à venir ; « all=1 » ajoute ceux terminés depuis moins de 6 mois.
  if (!includePast) qCond.push("(end_at IS NULL OR end_at >= date('now'))");

  const sector = url.searchParams.get("sector");
  const publisher = url.searchParams.get("publisher");
  // Secteurs suivis du profil (09/10/2026, tuile « Pour toi » de la carte d'en-tête) : lu ici, hors du bloc
  // sort === "relevance" ci-dessous, pour que le compteur de la tuile reste juste même quand un autre tri est
  // choisi dans le menu « Trier ».
  const prefSectorsForTile = listParam(url, "prefSectors");

  // Tri par pertinence (08/10/2026, demande de Kevin : « applique le mécanisme d'Appels d'offres à Projets et
  // Radar »), même principe que tenders/list.ts : bailleur suivi (+3) et vues 7 jours (+0,5/vue, plafonné à 2), le
  // profil (secteur) passe avant. Pas de « fraîcheur » ici : dev_projects.updated_at est remis à jour pour TOUS les
  // projets à chaque collecte quotidienne (vérifié le 08/10/2026 : 404 lignes à la même date), donc ce n'est pas un
  // vrai signal de nouveauté — l'ajouter aurait fabriqué un classement sur une donnée qui ne veut rien dire. Pas de
  // région/type de marché non plus : un projet bailleur n'a ni l'un ni l'autre.
  let orderBy = "CASE WHEN end_at >= date('now') OR end_at IS NULL THEN 0 ELSE 1 END, COALESCE(budget_eur, 0) DESC, title";
  let orderBindings: unknown[] = [];
  const sortParam = url.searchParams.get("sort");
  // Menu « Trier » (09/10/2026, demande de Kevin : mêmes boutons de tri que le fil Appels d'offres) : Budget
  // décroissant et Populaires (vues 7 jours) existaient déjà implicitement dans l'ordre par défaut / le tri par
  // pertinence ci-dessous ; « Fin proche » (end_at croissant) est nouveau. Pas de « Plus récents » : aucune date
  // de fraîcheur fiable n'existe pour un projet (voir le commentaire plus haut).
  if (sortParam === "budget") {
    orderBy = "COALESCE(budget_eur, 0) DESC, title";
  } else if (sortParam === "deadline") {
    orderBy = "CASE WHEN end_at IS NULL THEN 1 ELSE 0 END, end_at ASC, title";
  } else if (sortParam === "popular") {
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    orderBy = "(SELECT COUNT(*) FROM project_events e WHERE e.project_aid = dev_projects.aid AND e.kind = 'view' AND e.day >= ?) DESC, title";
    orderBindings = [weekAgo];
  } else if (sortParam === "relevance") {
    const prefSectors = prefSectorsForTile;
    const followedBuyers = auth
      ? (await env.DB.prepare(`SELECT buyer_id FROM buyer_follows WHERE user_id = ?`).bind(auth.userId).all<{ buyer_id: string }>()).results.map((r) => r.buyer_id)
      : [];
    const followedMarks = followedBuyers.map(() => "?").join(",");
    const followedScore = followedBuyers.length > 0 ? `(CASE WHEN buyer_id IN (${followedMarks}) THEN 3 ELSE 0 END)` : "0";
    const profileMatch =
      prefSectors.length > 0 ? `(CASE WHEN sector IN (${prefSectors.map(() => "?").join(",")}) THEN 1 ELSE 0 END) DESC,` : "";
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    orderBy = `${profileMatch}
      ${followedScore}
      + MIN(2, 0.5 * (SELECT COUNT(*) FROM project_events e WHERE e.project_aid = dev_projects.aid AND e.kind = 'view' AND e.day >= ?))
      DESC, CASE WHEN end_at >= date('now') OR end_at IS NULL THEN 0 ELSE 1 END, COALESCE(budget_eur, 0) DESC, title`;
    orderBindings = [...prefSectors, ...followedBuyers, weekAgo];
  }

  // « where » : tous les filtres actifs — sert à la fois aux stats de la carte et à la pagination de la liste.
  // Plus de filtre par tuile depuis le 09/10/2026 (« déjà en cours »/« pas encore démarrés » retirées, voir plus
  // bas) : listWhere/listBindings n'ont donc plus besoin de diverger de where/whereBindings.
  const whereCond = [...qCond];
  const whereBindings = [...qBindings];
  if (sector) {
    whereCond.push("sector = ?");
    whereBindings.push(sector);
  }
  if (publisher) {
    whereCond.push("publisher_ref = ?");
    whereBindings.push(publisher);
  }
  const where = whereCond.join(" AND ");
  const listWhere = where;
  const listBindings = whereBindings;

  // Secteurs : tous les filtres sauf le secteur lui-même, pour que chaque pastille garde son propre total.
  const sectorCond = [...qCond];
  const sectorBindings = [...qBindings];
  if (publisher) {
    sectorCond.push("publisher_ref = ?");
    sectorBindings.push(publisher);
  }
  const sectorWhere = sectorCond.join(" AND ");

  // Organismes : même principe, sans le filtre organisme lui-même.
  const publisherCond = [...qCond];
  const publisherBindings = [...qBindings];
  if (sector) {
    publisherCond.push("sector = ?");
    publisherBindings.push(sector);
  }
  const publisherWhere = publisherCond.join(" AND ");

  const [rows, count, stats, publishers, sectors] = await Promise.all([
    env.DB.prepare(
      `SELECT dev_projects.aid, publisher_ref, publisher, title, dev_projects.description, title_fr, description_fr, status, start_at, end_at, budget_eur, spend_eur, sector, url,
              b.slug AS buyer_slug, b.logo_url AS buyer_logo_url
       FROM dev_projects LEFT JOIN buyers b ON b.id = dev_projects.buyer_id AND b.profile_public = 1
       WHERE ${listWhere}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`
    )
      .bind(...listBindings, ...orderBindings, PAGE_SIZE, offset)
      .all<{
        aid: string; publisher_ref: string; publisher: string; title: string; description: string | null;
        title_fr: string | null; description_fr: string | null; status: string | null; start_at: string | null;
        end_at: string | null; budget_eur: number | null; spend_eur: number | null; sector: string | null; url: string;
        buyer_slug: string | null; buyer_logo_url: string | null;
      }>(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM dev_projects WHERE ${listWhere}`).bind(...listBindings).first<{ total: number }>(),
    env.DB.prepare(
      `SELECT COUNT(*) AS total,
              COUNT(CASE WHEN start_at IS NOT NULL AND date(start_at) > date('now') THEN 1 END) AS upcoming,
              COUNT(CASE WHEN start_at IS NULL OR date(start_at) <= date('now') THEN 1 END) AS ongoing,
              COUNT(CASE WHEN ${prefSectorsForTile.length > 0 ? `sector IN (${prefSectorsForTile.map(() => "?").join(",")})` : "1"} THEN 1 END) AS profile_match
       FROM dev_projects WHERE ${where}`
    )
      .bind(...whereBindings, ...prefSectorsForTile)
      .first<{ total: number; upcoming: number; ongoing: number; profile_match: number }>(),
    env.DB.prepare(
      `SELECT publisher_ref AS ref, publisher AS name, COUNT(*) AS n FROM dev_projects WHERE ${publisherWhere} GROUP BY publisher_ref, publisher ORDER BY n DESC`
    )
      .bind(...publisherBindings)
      .all(),
    env.DB.prepare(`SELECT sector AS name, COUNT(*) AS n FROM dev_projects WHERE sector IS NOT NULL AND ${sectorWhere} GROUP BY sector ORDER BY n DESC`)
      .bind(...sectorBindings)
      .all(),
  ]);
  // Stats d'interaction (vues/favoris/partages/clics, même principe que les AO et AOM Awards, 08/10/2026).
  const projectsWithStats = await attachProjectStats(env, rows.results, auth);
  return Response.json({
    ok: true,
    projects: projectsWithStats,
    publishers: publishers.results,
    sectors: sectors.results,
    pagination: { page: p, pageSize: PAGE_SIZE, total: count?.total ?? 0 },
    stats: { total: stats?.total ?? 0, upcoming: stats?.upcoming ?? 0, ongoing: stats?.ongoing ?? 0, profileMatch: stats?.profile_match ?? 0 },
  });
}

// Transactions datées d'un projet (08/10/2026, Datastore officiel IATI) : chargées au clic sur la carte, comme
// « AO similaires » — pas dans la réponse de listProjects (certains projets ont plusieurs dizaines de lignes).
export async function getProjectTransactions(env: Env, aid: string): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT type_code, date, value, currency, description FROM project_transactions WHERE project_aid = ? ORDER BY date ASC`
  )
    .bind(aid)
    .all<{ type_code: string; date: string; value: number; currency: string | null; description: string | null }>();
  return Response.json({ ok: true, transactions: results });
}
