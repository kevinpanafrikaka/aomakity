import type { Env } from "./types";

// Vue d'ensemble de la version admin (10/10/2026) : les chiffres qui s'accumulaient sans nulle part où les voir
// autrement qu'une requête SQL directe — fiches à valider, signalements, sources. Lecture seule en V1 (décision
// de Kevin à confirmer bloc par bloc avant d'ajouter des actions). Protégée en amont par api-gateway (requireAdmin).
export async function getAdminOverview(env: Env): Promise<Response> {
  const [reports, firms, buyers, sources, claims] = await Promise.all([
    env.DB.prepare(`SELECT (SELECT COUNT(*) FROM company_reports) AS companies, (SELECT COUNT(*) FROM buyer_reports) AS buyers`).first<{
      companies: number;
      buyers: number;
    }>(),
    env.DB.prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN needs_review = 1 THEN 1 ELSE 0 END) AS needsReview,
              SUM(CASE WHEN profile_public = 0 THEN 1 ELSE 0 END) AS draft
       FROM firms`
    ).first<{ total: number; needsReview: number; draft: number }>(),
    env.DB.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN profile_public = 0 THEN 1 ELSE 0 END) AS draft FROM buyers`).first<{
      total: number;
      draft: number;
    }>(),
    env.DB.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active FROM sources`).first<{
      total: number;
      active: number;
    }>(),
    env.DB.prepare(`SELECT COUNT(*) AS pending FROM page_claims WHERE status = 'pending_review'`).first<{ pending: number }>(),
  ]);

  return Response.json({
    ok: true,
    reports: { companies: reports?.companies ?? 0, buyers: reports?.buyers ?? 0 },
    firms: { total: firms?.total ?? 0, needsReview: firms?.needsReview ?? 0, draft: firms?.draft ?? 0 },
    buyers: { total: buyers?.total ?? 0, draft: buyers?.draft ?? 0 },
    sources: { total: sources?.total ?? 0, active: sources?.active ?? 0 },
    claims: { pending: claims?.pending ?? 0 },
  });
}

// Fiches à valider (10/10/2026) : entreprises à revoir ou en brouillon, émetteurs en brouillon. Lecture seule.
export async function listAdminFirms(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT id, slug, name, kind, needs_review, profile_public, verified, created_at FROM firms
     WHERE needs_review = 1 OR profile_public = 0
     ORDER BY needs_review DESC, created_at DESC LIMIT 200`
  ).all();
  return Response.json({ ok: true, firms: results });
}

export async function listAdminBuyers(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT id, slug, name, kind, profile_public, verified, created_at FROM buyers
     WHERE profile_public = 0 ORDER BY created_at DESC LIMIT 200`
  ).all();
  return Response.json({ ok: true, buyers: results });
}

// Signalements (10/10/2026) : jointure sur le nom quand la fiche existe encore (company_id peut aussi être
// l'identifiant « telemo:... » d'une inscrite sans fiche, voir firms.ts reportCompany — la jointure ne matche
// alors rien, ce qui est honnête : pas de nom inventé, l'identifiant brut reste affiché).
export async function listAdminReports(env: Env): Promise<Response> {
  const [companies, buyers] = await Promise.all([
    env.DB.prepare(
      `SELECT r.id, r.company_id, r.message, r.user_id, r.created_at, f.name AS firm_name
       FROM company_reports r LEFT JOIN firms f ON f.id = r.company_id
       ORDER BY r.created_at DESC LIMIT 100`
    ).all(),
    env.DB.prepare(
      `SELECT r.id, r.buyer_id, r.message, r.user_id, r.created_at, b.name AS buyer_name
       FROM buyer_reports r LEFT JOIN buyers b ON b.id = r.buyer_id
       ORDER BY r.created_at DESC LIMIT 100`
    ).all(),
  ]);
  return Response.json({ ok: true, companies: companies.results, buyers: buyers.results });
}
