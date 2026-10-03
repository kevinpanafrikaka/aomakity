import type { Env } from "./types";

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

export async function listFirmProfiles(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT ${PROFILE_FIELDS} FROM firms f WHERE f.profile_public = 1 ORDER BY awards_count DESC, f.name`).all();
  return Response.json({ ok: true, firms: results });
}

export async function getFirmProfile(env: Env, slug: string): Promise<Response> {
  if (!SLUG.test(slug)) return notFound();
  const firm = await env.DB.prepare(`SELECT ${PROFILE_FIELDS} FROM firms f WHERE f.slug = ? AND f.profile_public = 1`).bind(slug).first<{ id: string } & Record<string, unknown>>();
  if (!firm) return notFound();

  const [sectors, awards] = await Promise.all([
    env.DB.prepare(
      `SELECT a.sector AS label, COUNT(*) AS n FROM awards a WHERE a.firm_id = ? AND a.duplicate_of IS NULL AND a.sector IS NOT NULL GROUP BY a.sector ORDER BY n DESC LIMIT 3`
    )
      .bind(firm.id)
      .all<{ label: string; n: number }>(),
    env.DB.prepare(
      `SELECT a.id, a.buyer, a.object, a.amount, a.currency, a.reference, a.awarded_at, a.provisional, a.sector, a.tender_id, t.source_url, t.source, t.published_at
         FROM awards a JOIN tenders t ON t.id = a.notice_id WHERE a.firm_id = ? AND a.duplicate_of IS NULL ORDER BY COALESCE(a.awarded_at, t.published_at) DESC`
    )
      .bind(firm.id)
      .all(),
  ]);

  return Response.json({ ok: true, firm, stats: { sectors: sectors.results }, awards: awards.results });
}
