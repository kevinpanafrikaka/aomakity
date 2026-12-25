import { collectedPublic, type Env } from "./types";

// Fiches publiques des entreprises (02/10/2026, migration 044) : les attributaires des marchés publics. Créées en
// brouillon par enrichment/src/firm-name.ts à chaque avis d'attribution lu, publiées à la main par Kevin après
// validation du regroupement (voir docs/entreprises.md) — jamais une fiche dont `kind = 'personne'`. `awards.buyer`
// reste du texte libre (pas de jointure avec buyers) : c'est le nom tel que l'avis d'attribution l'a publié.
// `origin` (migration 057) : nationale/internationale — un marché remporté en Guinée n'implique pas une entreprise
// guinéenne (financement international = souvent ouvert à l'international) ; posé à la main après vérification de
// chaque fiche contre sa source, jamais deviné depuis le nom (voir docs/entreprises.md).
const SLUG = /^[a-z0-9-]{1,80}$/;

const notFound = () => Response.json({ ok: false, error: { code: "not_found", message: "Entreprise introuvable" } }, { status: 404 });

const PROFILE_FIELDS = `f.id, f.slug, f.name, f.kind, f.origin, f.description, f.website, f.accent_color, f.initials, f.logo_url, f.verified, f.managed_by,
  (SELECT COUNT(*) FROM awards a WHERE a.firm_id = f.id AND a.duplicate_of IS NULL) AS awards_count,
  (SELECT MAX(COALESCE(a.awarded_at, a.created_at)) FROM awards a WHERE a.firm_id = f.id AND a.duplicate_of IS NULL) AS latest_award_at`;

// Visibilité (24/12/2026, décision de Kevin) : sauf COLLECTED_PUBLIC = "1" ou appel admin, seules les Pages reprises par
// leur entreprise sont publiques ; les fiches collectées (attributaires, inscrits Telemo) restent en base pour l'admin.
const showCollected = (env: Env, admin: boolean) => admin || collectedPublic(env);
const firmScope = (env: Env, admin: boolean, alias = "f") => (showCollected(env, admin) ? "" : ` AND ${alias}.managed_by = 'owner'`);

export async function listFirmProfiles(env: Env, admin = false): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT ${PROFILE_FIELDS} FROM firms f WHERE f.profile_public = 1${firmScope(env, admin)} ORDER BY awards_count DESC, f.name`).all();
  return Response.json({ ok: true, firms: results });
}

// Annuaire des entreprises (03/10/2026, décision de Kevin : « toutes les entreprises enregistrées de Guinée », les marchés gagnés vivent dans AOM Awards) :
// fiches d'attributaires (firms, publiques) + entreprises inscrites sur Telemo (company_registry, migration 061) qui n'ont pas de fiche. Une entreprise
// inscrite ET attributaire apparaît une seule fois (sa fiche, avec les informations d'immatriculation). Nationales = enregistrées en Guinée (inscrits Telemo +
// attributaires nationaux) ; Internationales = attributaires étrangers (16 le 03/10/2026), jamais mélangés aux nationales par défaut.
const PAGE_SIZE = 30;
const REGISTRY_KIND = `CASE
  WHEN upper(r.name) LIKE 'GROUPEMENT%' THEN 'groupement'
  WHEN upper(r.name) LIKE '%ASSOCIATION%' OR upper(r.name) LIKE 'ONG %' OR upper(r.name) LIKE '% ONG %' OR upper(r.name) LIKE '%FEDERATION%' OR upper(r.name) LIKE '%COOP%RATIVE%' OR upper(r.name) LIKE '%FONDATION%' THEN 'association'
  WHEN upper(r.name) LIKE 'MINISTERE%' OR upper(r.name) LIKE '%DIRECTION NATIONALE%' THEN 'public'
  ELSE 'entreprise' END`;
// Entreprises inscrites sur Telemo sans fiche d'attributaire (05/10/2026, demande de Kevin : « toutes les
// entreprises aient une fiche sans exception ») : reg_key est déjà une clé unique par source (regKey() côté
// collecteur, alnum majuscule) — on la réutilise telle quelle en minuscule comme identifiant d'URL, sans
// migration ni nouvelle colonne. getFirmProfile sait résoudre ce slug en repli quand il n'existe pas dans firms.
const base = (env: Env, admin: boolean) => `WITH base AS (
  SELECT f.id AS id, f.slug AS slug, f.name AS name, f.kind AS kind, f.origin AS origin, f.logo_url AS logo_url, f.accent_color AS accent_color, f.initials AS initials,
         f.verified AS verified, f.managed_by AS managed_by, (SELECT COUNT(*) FROM awards a WHERE a.firm_id = f.id AND a.duplicate_of IS NULL) AS awards_count,
         r.reg_number AS reg_number, r.city AS city, r.address AS address, r.phone AS phone, r.registered_year AS registered_year
    FROM firms f LEFT JOIN company_registry r ON r.firm_id = f.id WHERE f.profile_public = 1${firmScope(env, admin)} AND f.origin = ?
  UNION ALL
  SELECT r.id, lower(r.reg_key), r.name, ${REGISTRY_KIND}, 'nationale', NULL, NULL, NULL, 0, 'makony', 0, r.reg_number, r.city, r.address, r.phone, r.registered_year
    FROM company_registry r WHERE r.firm_id IS NULL AND ? = 'nationale'${showCollected(env, admin) ? "" : " AND 0"}
)`;

export async function listCompanies(env: Env, url: URL, admin = false): Promise<Response> {
  const BASE = base(env, admin);
  const all = showCollected(env, admin);
  const origin = url.searchParams.get("origin") === "internationale" ? "internationale" : "nationale";
  const kind = url.searchParams.get("kind") ?? "";
  const city = (url.searchParams.get("city") ?? "").slice(0, 60);
  const withAwards = url.searchParams.get("awards") === "1";
  const rawQ = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const page = Math.max(1, Math.min(200, Number(url.searchParams.get("page")) || 1));
  const like = rawQ.length >= 2 ? `%${rawQ.replace(/[\\%_]/g, "")}%` : null;

  const common: string[] = [];
  const commonBind: unknown[] = [];
  if (like) {
    common.push("(name LIKE ? OR reg_number LIKE ?)");
    commonBind.push(like, like);
  }
  if (city) {
    common.push("city = ?");
    commonBind.push(city);
  }
  if (withAwards) common.push("awards_count > 0");
  const filters = [...common];
  const bind = [...commonBind];
  if (["entreprise", "groupement", "association", "public"].includes(kind)) {
    filters.push("kind = ?");
    bind.push(kind);
  }
  const where = (list: string[]) => (list.length ? `WHERE ${list.join(" AND ")}` : "");

  const [rows, total, kinds, cities, nat, intl] = await Promise.all([
    env.DB.prepare(
      `${BASE} SELECT * FROM base ${where(filters)} ORDER BY awards_count DESC, registered_year IS NULL, registered_year DESC, name LIMIT ? OFFSET ?`
    )
      .bind(origin, origin, ...bind, PAGE_SIZE, (page - 1) * PAGE_SIZE)
      .all(),
    env.DB.prepare(`${BASE} SELECT COUNT(*) AS n FROM base ${where(filters)}`).bind(origin, origin, ...bind).first<{ n: number }>(),
    env.DB.prepare(`${BASE} SELECT kind, COUNT(*) AS n FROM base ${where(common)} GROUP BY kind`).bind(origin, origin, ...commonBind).all<{ kind: string; n: number }>(),
    env.DB.prepare(`SELECT city AS name, COUNT(*) AS n FROM company_registry WHERE city IS NOT NULL${all ? "" : " AND 0"} GROUP BY city ORDER BY n DESC LIMIT 12`).all(),
    env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM firms f WHERE profile_public = 1${firmScope(env, admin)} AND origin = 'nationale') + (SELECT COUNT(*) FROM company_registry WHERE firm_id IS NULL${all ? "" : " AND 0"}) AS n`
    ).first<{ n: number }>(),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM firms f WHERE profile_public = 1${firmScope(env, admin)} AND origin = 'internationale'`).first<{ n: number }>(),
  ]);
  return Response.json({
    ok: true,
    companies: rows.results,
    kinds: kinds.results,
    cities: cities.results,
    counts: { nationale: nat?.n ?? 0, internationale: intl?.n ?? 0 },
    pagination: { page, pageSize: PAGE_SIZE, total: total?.n ?? 0 },
  });
}

// Même logique que REGISTRY_KIND (SQL) ci-dessus, pour la fiche individuelle d'une entreprise inscrite sans attribution.
function guessRegistryKind(name: string): "groupement" | "association" | "public" | "entreprise" {
  const upper = name.toUpperCase();
  if (upper.startsWith("GROUPEMENT")) return "groupement";
  if (/ASSOCIATION|ONG |FEDERATION|COOP[ÉE]RATIVE|FONDATION/.test(upper)) return "association";
  if (upper.startsWith("MINISTERE") || upper.startsWith("MINISTÈRE") || upper.includes("DIRECTION NATIONALE")) return "public";
  return "entreprise";
}

export async function getFirmProfile(env: Env, slug: string, admin = false): Promise<Response> {
  if (!SLUG.test(slug)) return notFound();
  const firm = await env.DB.prepare(`SELECT ${PROFILE_FIELDS} FROM firms f WHERE f.slug = ? AND f.profile_public = 1${firmScope(env, admin)}`).bind(slug).first<{ id: string } & Record<string, unknown>>();
  if (!firm) return showCollected(env, admin) ? getRegistryOnlyProfile(env, slug) : notFound();
  // Les attributions sont des données collectées : masquées aussi sur une Page reprise (AOM Awards vierge).
  if (!showCollected(env, admin)) {
    const registry = await env.DB.prepare(`SELECT reg_number, city, registered_year FROM company_registry WHERE firm_id = ? LIMIT 1`).bind(firm.id).first();
    return Response.json({ ok: true, firm: { ...firm, awards_count: 0, latest_award_at: null }, registry: registry ?? null, stats: { sectors: [] }, awards: [] });
  }

  const [registry, sectors, awards] = await Promise.all([
    env.DB.prepare(`SELECT reg_number, city, address, phone, registered_year FROM company_registry WHERE firm_id = ? LIMIT 1`).bind(firm.id).first(),
    env.DB.prepare(
      `SELECT a.sector AS label, COUNT(*) AS n FROM awards a WHERE a.firm_id = ? AND a.duplicate_of IS NULL AND a.sector IS NOT NULL GROUP BY a.sector ORDER BY n DESC LIMIT 3`
    )
      .bind(firm.id)
      .all<{ label: string; n: number }>(),
    env.DB.prepare(
      `SELECT a.id, a.buyer, a.object, a.amount, a.currency, a.reference, a.awarded_at, a.provisional, a.sector, a.tender_id, NULLIF(a.lot_label, '') AS lot_label, t.source_url, t.source, t.published_at
         FROM awards a JOIN tenders t ON t.id = a.notice_id WHERE a.firm_id = ? AND a.duplicate_of IS NULL ORDER BY COALESCE(a.awarded_at, t.published_at) DESC`
    )
      .bind(firm.id)
      .all(),
  ]);

  return Response.json({ ok: true, firm, registry: registry ?? null, stats: { sectors: sectors.results }, awards: awards.results });
}

// Fiche d'une entreprise inscrite sur Telemo mais jamais vue gagnante d'un marché (05/10/2026, demande de Kevin :
// « toute entreprise ait une fiche sans exception ») — même forme de réponse que getFirmProfile, sans attribution
// ni secteur, pour que FirmDetailPage affiche la même structure de carte.
async function getRegistryOnlyProfile(env: Env, slug: string): Promise<Response> {
  const reg = await env.DB
    .prepare(`SELECT id, name, reg_number, city, address, phone, registered_year FROM company_registry WHERE lower(reg_key) = ? AND firm_id IS NULL`)
    .bind(slug)
    .first<{ id: string; name: string; reg_number: string; city: string | null; address: string | null; phone: string | null; registered_year: number | null }>();
  if (!reg) return notFound();
  const firm = {
    id: reg.id,
    slug,
    name: reg.name,
    kind: guessRegistryKind(reg.name),
    origin: "nationale" as const,
    description: null,
    website: null,
    accent_color: null,
    initials: null,
    logo_url: null,
    verified: 0,
    managed_by: "makony",
    awards_count: 0,
    latest_award_at: null,
  };
  const registry = { reg_number: reg.reg_number, city: reg.city, address: reg.address, phone: reg.phone, registered_year: reg.registered_year };
  return Response.json({ ok: true, firm, registry, stats: { sectors: [] }, awards: [] });
}

// « Signaler une erreur » sur une entreprise (fiche d'attributaire ou inscrite de l'annuaire) : mêmes règles que pour les
// émetteurs — message court, connecté ou non, 5 signalements par jour et par entreprise au plus.
export async function reportCompany(env: Env, request: Request, userId: string | null, rawId: string): Promise<Response> {
  let id = rawId;
  try {
    id = decodeURIComponent(rawId);
  } catch {
    return notFound();
  }
  if (!/^[A-Za-z0-9_:-]{1,80}$/.test(id)) return notFound();
  const body = (await request.json().catch(() => null)) as { message?: string } | null;
  const message = (body?.message ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (message.length < 5) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "Décris l'erreur en quelques mots" } }, { status: 400 });
  }
  const known =
    (await env.DB.prepare(`SELECT id FROM firms WHERE id = ? AND profile_public = 1`).bind(id).first()) ??
    (await env.DB.prepare(`SELECT id FROM company_registry WHERE id = ?`).bind(id).first());
  if (!known) return notFound();
  const today = await env.DB.prepare(`SELECT COUNT(*) AS n FROM company_reports WHERE company_id = ? AND created_at >= datetime('now', '-1 day')`).bind(id).first<{ n: number }>();
  if ((today?.n ?? 0) >= 5) {
    return Response.json({ ok: false, error: { code: "too_many", message: "Déjà plusieurs signalements aujourd'hui. Merci, nous les lisons." } }, { status: 429 });
  }
  await env.DB.prepare(`INSERT INTO company_reports (company_id, message, user_id) VALUES (?, ?, ?)`).bind(id, message, userId).run();
  return Response.json({ ok: true });
}
