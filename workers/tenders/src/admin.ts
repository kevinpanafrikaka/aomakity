import type { Env } from "./types";

// Vue d'ensemble de la version admin (10/10/2026) : les chiffres qui s'accumulaient sans nulle part où les voir
// autrement qu'une requête SQL directe — fiches à valider, signalements, sources. Lecture seule en V1 (décision
// de Kevin à confirmer bloc par bloc avant d'ajouter des actions). Protégée en amont par api-gateway (requireAdmin).
export async function getAdminOverview(env: Env): Promise<Response> {
  const [reports, firms, buyers, sources] = await Promise.all([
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
  ]);

  return Response.json({
    ok: true,
    reports: { companies: reports?.companies ?? 0, buyers: reports?.buyers ?? 0 },
    firms: { total: firms?.total ?? 0, needsReview: firms?.needsReview ?? 0, draft: firms?.draft ?? 0 },
    buyers: { total: buyers?.total ?? 0, draft: buyers?.draft ?? 0 },
    sources: { total: sources?.total ?? 0, active: sources?.active ?? 0 },
  });
}
