import type { Env } from "./types";

// Onglet admin « Coût IA » (10/10/2026) : volumes d'appels et de jetons par modèle sur les 7 derniers jours — pas
// de dollar affiché (les tarifs sont trop disparates selon le fournisseur et le niveau de confiance insuffisant
// pour un chiffre qu'on afficherait comme sûr) : juste de quoi repérer une dérive. api-gateway a déjà vérifié
// l'admin en amont (voir admin-guard.ts côté api-gateway), pas de contrôle supplémentaire ici.
export async function listAdminUsage(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT model, caller, COUNT(*) AS calls,
            SUM(CASE WHEN cached = 1 THEN 1 ELSE 0 END) AS cachedCalls,
            SUM(COALESCE(prompt_tokens, 0)) AS promptTokens,
            SUM(COALESCE(completion_tokens, 0)) AS completionTokens
     FROM ai_usage
     WHERE created_at >= datetime('now', '-7 days')
     GROUP BY model, caller
     ORDER BY calls DESC
     LIMIT 50`
  ).all();
  return Response.json({ ok: true, usage: results });
}
