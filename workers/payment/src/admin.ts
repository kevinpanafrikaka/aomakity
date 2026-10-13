import type { Env } from "./types";

// Onglet admin « Abonnements » (10/10/2026) : payment n'a pas accès à db-users (voir internal.ts côté user), donc
// pas d'email ni de nom ici — la page admin recoupe avec /api/admin/users par user_id côté client. api-gateway a
// déjà vérifié l'admin en amont (voir admin-guard.ts côté api-gateway).
export async function listAdminSubscriptions(env: Env): Promise<Response> {
  const [subscriptions, transactions] = await Promise.all([
    env.DB.prepare(`SELECT user_id, plan, status, current_period_end, cancelled_at FROM subscriptions ORDER BY current_period_end DESC LIMIT 200`).all(),
    env.DB.prepare(`SELECT id, user_id, plan, period, amount, currency, status, created_at FROM transactions ORDER BY created_at DESC LIMIT 100`).all(),
  ]);
  return Response.json({ ok: true, subscriptions: subscriptions.results, transactions: transactions.results });
}
