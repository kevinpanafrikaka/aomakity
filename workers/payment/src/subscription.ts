import type { AuthedUser, Env } from "./types";

interface SubscriptionRow {
  plan: string;
  status: string;
  current_period_end: string;
  cancelled_at: string | null;
  auto_renew: number;
  period: string;
}

interface TransactionListRow {
  id: string;
  plan: string;
  period: string;
  amount: number;
  currency: string;
  status: string;
  created_at: string;
}

// Abonnement courant du client connecté (page /abonnement : « actif jusqu'au… »).
export async function getSubscription(env: Env, auth: AuthedUser): Promise<Response> {
  const row = await env.DB.prepare(`SELECT plan, status, current_period_end, cancelled_at, auto_renew, period FROM subscriptions WHERE user_id = ?`)
    .bind(auth.userId)
    .first<SubscriptionRow>();
  return Response.json({ ok: true, subscription: row ?? null });
}

// Historique des paiements du client (les plus récents d'abord). La référence affichée est la même que sur le reçu.
export async function listTransactions(env: Env, auth: AuthedUser): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT id, plan, period, amount, currency, status, created_at FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`
  )
    .bind(auth.userId)
    .all<TransactionListRow>();
  return Response.json({ ok: true, transactions: results });
}

// Résiliation : les paiements sont des périodes payées d'avance sans prélèvement automatique. Résilier marque donc
// l'abonnement (l'accès reste actif jusqu'à la fin de la période payée, puis le cron le fait expirer). Réversible
// tant que la période n'est pas écoulée. Idempotent.
export async function cancelSubscription(env: Env, auth: AuthedUser): Promise<Response> {
  return setCancelled(env, auth, true);
}

export async function resumeSubscription(env: Env, auth: AuthedUser): Promise<Response> {
  return setCancelled(env, auth, false);
}

async function setCancelled(env: Env, auth: AuthedUser, cancel: boolean): Promise<Response> {
  const row = await env.DB.prepare(`SELECT status, current_period_end FROM subscriptions WHERE user_id = ?`)
    .bind(auth.userId)
    .first<{ status: string; current_period_end: string }>();
  const stillRunning = row && row.status !== 'expired' && Date.parse(row.current_period_end) > Date.now();
  if (!stillRunning) {
    return Response.json(
      { ok: false, error: { code: 'no_active_subscription', message: 'Aucun abonnement en cours' } },
      { status: 404 }
    );
  }
  await env.DB.prepare(
    `UPDATE subscriptions SET status = ?, cancelled_at = ?, updated_at = datetime('now') WHERE user_id = ?`
  )
    .bind(cancel ? 'cancelled' : 'active', cancel ? new Date().toISOString() : null, auth.userId)
    .run();
  return getSubscription(env, auth);
}

// Cron quotidien : les abonnements dont la période est écoulée passent à « expired » et le compte revient en
// Free (auparavant rien ne les terminait : un abonnement payé une fois restait actif pour toujours). L'ordre
// compte : on ne marque « expired » qu'après avoir rétrogradé le compte, pour qu'un échec soit repris le
// lendemain plutôt que de laisser un compte payant sans abonnement.
export async function expireSubscriptions(env: Env): Promise<number> {
  const { results } = await env.DB.prepare(
    `SELECT user_id FROM subscriptions WHERE status IN ('active', 'cancelled') AND current_period_end < ?`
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

// Un paiement « pending » depuis plus de 24 h ne se confirmera plus : le lien de paiement ChapChapPay expire, et un
// échec ou une annulation peut ne jamais nous être notifié (constaté le 29/09/2026 : opération en « Échec » chez eux,
// toujours « pending » chez nous). On le passe en « failed » pour que l'historique ne reste pas bloqué. Sans risque
// pour un paiement tardif : webhook.ts n'ignore que les transactions déjà en « success », donc une notification de
// succès qui arriverait après coup ré-active bien l'abonnement.
export async function failStalePayments(env: Env): Promise<number> {
  const result = await env.DB.prepare(
    `UPDATE transactions SET status = 'failed', updated_at = datetime('now')
     WHERE status = 'pending' AND provider = 'chapchappay' AND created_at < datetime('now', '-24 hours')`
  ).run();
  return result.meta.changes ?? 0;
}
