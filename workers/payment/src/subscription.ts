import type { AuthedUser, Env } from "./types";

interface SubscriptionRow {
  plan: string;
  status: string;
  current_period_end: string;
}

// Abonnement courant du client connecté (page /abonnement : « actif jusqu'au… »).
export async function getSubscription(env: Env, auth: AuthedUser): Promise<Response> {
  const row = await env.DB.prepare(`SELECT plan, status, current_period_end FROM subscriptions WHERE user_id = ?`)
    .bind(auth.userId)
    .first<SubscriptionRow>();
  return Response.json({ ok: true, subscription: row ?? null });
}

// Cron quotidien : les abonnements dont la période est écoulée passent à « expired » et le compte revient en
// Free (auparavant rien ne les terminait : un abonnement payé une fois restait actif pour toujours). L'ordre
// compte : on ne marque « expired » qu'après avoir rétrogradé le compte, pour qu'un échec soit repris le
// lendemain plutôt que de laisser un compte payant sans abonnement.
export async function expireSubscriptions(env: Env): Promise<number> {
  const { results } = await env.DB.prepare(
    `SELECT user_id FROM subscriptions WHERE status = 'active' AND current_period_end < ?`
  )
    .bind(new Date().toISOString())
    .all<{ user_id: string }>();

  let expired = 0;
  for (const { user_id } of results) {
    const response = await env.USER.fetch("https://internal/internal/set-plan", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ userId: user_id, plan: "free" }),
    });
    if (!response.ok) {
      console.log(JSON.stringify({ level: "error", worker: "payment", userId: user_id, message: `set-plan free : HTTP ${response.status}` }));
      continue;
    }
    await env.DB.prepare(`UPDATE subscriptions SET status = 'expired', updated_at = datetime('now') WHERE user_id = ?`)
      .bind(user_id)
      .run();
    expired++;
  }
  return expired;
}
