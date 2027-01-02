import type { AuthedUser, Env, SearchParams, TenderRow } from "./types";
import { attachStats } from "./stats";
import { DEMO_SQL, isTester } from "./testers";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const SELECT_FIELDS = `id, reference, title, description, summary, summary_details, buyer, source, source_url, country, region, sector,
  market_type, procurement_type, published_at, deadline_at, budget_amount, budget_currency, pdf_url, status, enriched, display_title, created_at, issuer_card,
  (SELECT slug FROM buyers b WHERE b.id = tenders.buyer_id AND b.profile_public = 1) AS buyer_slug,
  CASE WHEN image_keys IS NULL THEN 0 ELSE json_array_length(image_keys) END AS image_count,
  (SELECT group_concat(DISTINCT d.source) FROM tenders d WHERE d.duplicate_of = tenders.id AND d.status = 'duplicate' AND d.source != tenders.source) AS also_sources`;

const MAX_LIST_VALUES = 20;

// Sous-requête « cet AO est nouveau pour l'utilisateur » (un seul paramètre : l'identifiant de l'utilisateur).
// Un AO publié par plusieurs sources (doublons masqués, voir migration 048) est « nouveau » pour qui suit l'une d'elles.
const NEW_FOR_USER = `SELECT 1 FROM source_follows f WHERE f.user_id = ? AND tenders.created_at > COALESCE(f.last_seen_at, f.created_at)
  AND (f.source_id = tenders.source OR f.source_id IN (SELECT d.source FROM tenders d WHERE d.duplicate_of = tenders.id AND d.status = 'duplicate'))`;

function listParam(url: URL, name: string, max = MAX_LIST_VALUES): string[] {
  return (url.searchParams.get(name) ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0)
    .slice(0, max);
}

function parseSort(value: string | null): SearchParams["sort"] {
  return value === "deadline" || value === "popular" || value === "relevance" ? value : "recent";
}

function parseDeadlineWithin(value: string | null): number | undefined {
  const days = Number(value);
  return Number.isInteger(days) && days >= 1 && days <= 365 ? days : undefined;
}

function parsePublishedWithin(value: string | null): number | undefined {
  if (value === null || value === "") return undefined;
  const days = Number(value);
  return Number.isInteger(days) && days >= 0 && days <= 30 ? days : undefined;
}

export function parseSearchParams(url: URL): SearchParams {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(url.searchParams.get("pageSize") ?? String(DEFAULT_PAGE_SIZE)) || DEFAULT_PAGE_SIZE));

  return {
    q: url.searchParams.get("q"),
    sector: url.searchParams.get("sector"),
    region: url.searchParams.get("region"),
    marketType: url.searchParams.get("marketType"),
    procurementType: url.searchParams.get("procurementType"),
    sectors: listParam(url, "sectors"),
    regions: listParam(url, "regions"),
    procurementTypes: listParam(url, "procurementTypes"),
    prefSectors: listParam(url, "prefSectors"),
    prefRegions: listParam(url, "prefRegions"),
    prefProcurementTypes: listParam(url, "prefProcurementTypes"),
    sources: listParam(url, "sources"),
    ids: listParam(url, "ids", 60),
    buyers: listParam(url, "buyers"),
    sort: parseSort(url.searchParams.get("sort")),
    deadlineWithin: parseDeadlineWithin(url.searchParams.get("deadlineWithin")),
    publishedWithin: parsePublishedWithin(url.searchParams.get("publishedWithin")),
    includeClosed: url.searchParams.get("includeClosed") === "1",
    newOnly: url.searchParams.get("newOnly") === "1",
    newFirst: url.searchParams.get("newFirst") === "1",
    page,
    pageSize,
  };
}

export function buildSearchQuery(params: SearchParams): { where: string; bindings: unknown[] } {
  const conditions: string[] = [params.tester ? "status IN ('active', 'test')" : `(status = 'active' OR ${DEMO_SQL})`];
  const bindings: unknown[] = [];
  // Un AO dont la date limite est passée est masqué par défaut (décision de Kevin, 30/09/2026) ; sans date limite connue,
  // il reste visible pendant 90 jours après sa publication, puis est masqué lui aussi (règle du 30/09/2026). La date limite du jour compte encore comme ouverte. Calculé à la lecture : aucun statut à mettre à jour.
  if (!params.includeClosed) conditions.push("((deadline_at IS NULL AND (published_at IS NULL OR date(published_at) >= date('now', '-90 days'))) OR date(deadline_at) >= date('now'))");

  if (params.q) {
    conditions.push("(title LIKE ? OR display_title LIKE ? OR description LIKE ? OR summary LIKE ?)");
    const pattern = `%${params.q}%`;
    bindings.push(pattern, pattern, pattern, pattern);
  }
  if (params.sector) {
    conditions.push("sector = ?");
    bindings.push(params.sector);
  }
  if (params.region) {
    // Les marchés à couverture nationale (region = 'National', posé par enrichment) concernent
    // toutes les régions — ils remontent donc aussi quand on filtre sur une région précise.
    conditions.push("(region = ? OR region = 'National')");
    bindings.push(params.region);
  }
  if (params.marketType) {
    conditions.push("market_type = ?");
    bindings.push(params.marketType);
  }
  const marks = (n: number) => Array(n).fill("?").join(",");
  if (params.sectors && params.sectors.length > 0) {
    conditions.push(`sector IN (${marks(params.sectors.length)})`);
    bindings.push(...params.sectors);
  }
  if (params.regions && params.regions.length > 0) {
    conditions.push(`(region IN (${marks(params.regions.length)}) OR region = 'National')`);
    bindings.push(...params.regions);
  }
  if (params.procurementTypes && params.procurementTypes.length > 0) {
    conditions.push(`procurement_type IN (${marks(params.procurementTypes.length)})`);
    bindings.push(...params.procurementTypes);
  }
  // Nouveaux pour l'utilisateur : AO d'une source qu'il suit, arrivés depuis sa dernière consultation de « Mes sources »
  // (ou depuis son abonnement si jamais consultée). Sans utilisateur connu, le filtre ne s'applique pas.
  if (params.newOnly && params.userId) {
    conditions.push(`EXISTS (${NEW_FOR_USER})`);
    bindings.push(params.userId);
  }
  if (params.ids && params.ids.length > 0) {
    conditions.push(`id IN (${marks(params.ids.length)})`);
    bindings.push(...params.ids);
  }
  if (params.buyers && params.buyers.length > 0) {
    conditions.push(`buyer_id IN (SELECT id FROM buyers WHERE profile_public = 1 AND slug IN (${marks(params.buyers.length)}))`);
    bindings.push(...params.buyers);
  }
  if (params.sources && params.sources.length > 0) {
    // Une carte publiée par plusieurs sources apparaît pour chacune d'elles (doublons masqués rattachés par duplicate_of).
    const ids = `SELECT id FROM sources WHERE slug IN (${marks(params.sources.length)})`;
    conditions.push(`(source IN (${ids}) OR EXISTS (SELECT 1 FROM tenders d WHERE d.duplicate_of = tenders.id AND d.status = 'duplicate' AND d.source IN (${ids})))`);
    bindings.push(...params.sources, ...params.sources);
  }
  // Échéances : « bientôt clôturés » = date limite à venir (pas déjà passée) dans les N jours ; le tri par échéance
  // ne montre que les AO dont la date limite est encore devant nous.
  if (params.deadlineWithin) {
    conditions.push("deadline_at IS NOT NULL AND date(deadline_at) >= date('now') AND date(deadline_at) <= date('now', ?)");
    bindings.push(`+${params.deadlineWithin} days`);
  } else if (params.sort === "deadline") {
    conditions.push("deadline_at IS NOT NULL AND date(deadline_at) >= date('now')");
  }
  if (params.publishedWithin !== undefined) {
    conditions.push("date(published_at) >= date('now', ?)");
    bindings.push(`-${params.publishedWithin} days`);
  }
  if (params.procurementType) {
    conditions.push("procurement_type = ?");
    bindings.push(params.procurementType);
  }

  return { where: conditions.join(" AND "), bindings };
}

export async function listTenders(env: Env, url: URL, auth: AuthedUser | null = null): Promise<Response> {
  const params = parseSearchParams(url);
  params.userId = auth?.userId;
  params.tester = !!auth && (await isTester(env.DB, auth.userId));
  // Classement selon le profil : Nakry et Nimba seulement (01/01/2027, décision de Kevin). Gratuit = les plus récents d'abord.
  // Forfait tout juste pris : le cookie d'accès dit encore « free » (15 min au plus). Le site, qui connaît le vrai forfait, envoie
  // paid=1 : on répond plan_forbidden, il renouvelle le cookie et rejoue (lib/session.ts). Sans paid=1, tri par date, sans erreur.
  if (params.sort === "relevance" && (!auth || auth.plan === "free")) {
    if (auth && url.searchParams.get("paid") === "1") {
      return Response.json({ ok: false, error: { code: "plan_forbidden", message: "Le classement selon ton profil fait partie des forfaits Nakry et Nimba." } }, { status: 403 });
    }
    params.sort = "recent";
  }
  if (!auth) {
    params.newOnly = false;
    params.newFirst = false;
  }
  const { where, bindings } = buildSearchQuery(params);
  const offset = (params.page - 1) * params.pageSize;

  // Tris. « popular » = le plus de vues sur les 7 derniers jours (tender_events). « relevance » (onglet Pour toi) :
  // les filtres du profil ont déjà écarté ce qui ne correspond pas ; le score ordonne ce qui reste : source suivie
  // (+3), échéance proche (+3 dans 3 jours, +1,5 dans 7), fraîcheur (+2 sous 3 jours, +1 sous 7), succès récent
  // (+0,5 par vue sur 7 jours, plafonné à 2).
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  let orderBy = "published_at DESC";
  let orderBindings: unknown[] = [];
  if (params.sort === "deadline") {
    orderBy = "deadline_at ASC, published_at DESC";
  } else if (params.sort === "popular") {
    orderBy = "(SELECT COUNT(*) FROM tender_events e WHERE e.tender_id = tenders.id AND e.kind = 'view' AND e.day >= ?) DESC, published_at DESC";
    orderBindings = [weekAgo];
  } else if (params.sort === "relevance") {
    const followed = auth
      ? (await env.DB.prepare(`SELECT source_id FROM source_follows WHERE user_id = ?`).bind(auth.userId).all<{ source_id: string }>()).results.map((r) => r.source_id)
      : [];
    const followedMarks = followed.map(() => "?").join(",");
    const followedScore = followed.length > 0
      ? `(CASE WHEN source IN (${followedMarks}) OR EXISTS (SELECT 1 FROM tenders d WHERE d.duplicate_of = tenders.id AND d.status = 'duplicate' AND d.source IN (${followedMarks})) THEN 3 ELSE 0 END)`
      : "0";
    // Profil d'abord : un AO « correspond » si, pour chaque dimension renseignée dans le profil, sa valeur en fait partie
    // (une région « National » convient à toute région). Sans profil, tout correspond et l'ordre ne change pas.
    const inList = (column: string, values: string[] | undefined, national = false) =>
      values && values.length > 0 ? `(${column} IN (${values.map(() => "?").join(",")})${national ? ` OR ${column} = 'National'` : ""})` : "1";
    const profileMatch = `(CASE WHEN ${inList("sector", params.prefSectors)} AND ${inList("region", params.prefRegions, true)} AND ${inList("procurement_type", params.prefProcurementTypes)} THEN 1 ELSE 0 END) DESC,`;
    const profileBindings = [...(params.prefSectors ?? []), ...(params.prefRegions ?? []), ...(params.prefProcurementTypes ?? [])];
    orderBy = `${profileMatch}
      ${followedScore}
      + (CASE WHEN deadline_at IS NOT NULL AND date(deadline_at) BETWEEN date('now') AND date('now', '+3 days') THEN 3
              WHEN deadline_at IS NOT NULL AND date(deadline_at) BETWEEN date('now') AND date('now', '+7 days') THEN 1.5 ELSE 0 END)
      + (CASE WHEN date(published_at) >= date('now', '-3 days') THEN 2 WHEN date(published_at) >= date('now', '-7 days') THEN 1 ELSE 0 END)
      + MIN(2, 0.5 * (SELECT COUNT(*) FROM tender_events e WHERE e.tender_id = tenders.id AND e.kind = 'view' AND e.day >= ?))
      DESC, published_at DESC`;
    orderBindings = [...profileBindings, ...followed, ...followed, weekAgo];
  }

  // « Nouveaux d'abord » (Mes sources) : les AO nouveaux pour l'utilisateur passent devant, le reste garde l'ordre demandé.
  if (params.newFirst && auth) {
    orderBy = `(CASE WHEN EXISTS (${NEW_FOR_USER}) THEN 1 ELSE 0 END) DESC, ${orderBy}`;
    orderBindings = [auth.userId, ...orderBindings];
  }

  const [rows, count] = await Promise.all([
    env.DB.prepare(
      `SELECT ${SELECT_FIELDS} FROM tenders WHERE ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`
    )
      .bind(...bindings, ...orderBindings, params.pageSize, offset)
      .all<TenderRow>(),
    env.DB.prepare(`SELECT COUNT(*) as total FROM tenders WHERE ${where}`)
      .bind(...bindings)
      .first<{ total: number }>(),
  ]);

  // Drapeau is_new pour les sources suivies : sert au séparateur « Déjà vus » et à la pastille « Nouveau ».
  let sinceBySource: Map<string, string> | null = null;
  if (auth) {
    const { results: follows } = await env.DB.prepare(`SELECT source_id, COALESCE(last_seen_at, created_at) AS since FROM source_follows WHERE user_id = ?`)
      .bind(auth.userId)
      .all<{ source_id: string; since: string }>();
    sinceBySource = new Map(follows.map((f) => [f.source_id, f.since]));
  }
  const withNew = rows.results.map((row) => {
    // La carte compte comme suivie si l'une de ses sources l'est (la plus ancienne consultation fait foi).
    const all = [row.source, ...(row.also_sources ? row.also_sources.split(",") : [])].filter((x): x is string => !!x);
    const sinces = sinceBySource ? all.map((id) => sinceBySource!.get(id)).filter((x): x is string => x !== undefined) : [];
    const since = sinces.length > 0 ? sinces.sort()[0] : undefined;
    return since === undefined ? row : { ...row, is_new: !!row.created_at && row.created_at > since };
  });

  return Response.json({
    ok: true,
    tenders: await attachStats(env, withNew, auth),
    pagination: { page: params.page, pageSize: params.pageSize, total: count?.total ?? 0 },
  });
}
