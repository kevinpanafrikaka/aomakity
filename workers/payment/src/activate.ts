import type { Env, TransactionRow } from "./types";
import { periodDays } from "./plans";

// Activation d'un forfait après un paiement confirmé, commune à ChapChapPay (webhook.ts) et Chariow (chariow.ts).
// Appeler seulement après avoir fait passer la transaction de 'pending' à 'success' (une seule fois).
export async function activateSubscription(env: Env, transaction: TransactionRow): Promise<string> {
  // Renouvellement du même forfait encore actif : la nouvelle période s'ajoute à la fin de la précédente (le
  // client ne perd pas les jours restants). Changement de forfait ou abonnement expiré : elle part de maintenant.
  const existing = await env.DB.prepare(
    `SELECT plan, status, current_period_end, last_transaction_id FROM subscriptions WHERE user_id = ?`
  )
    .bind(transaction.user_id)
    .first<{ plan: string; status: string; current_period_end: string; last_transaction_id: string | null }>();

  // Déjà appliqué pour CE paiement (nouvel essai après une panne du worker user) : on ne rallonge pas une deuxième
  // fois la période, on refait seulement la mise à jour du forfait. Rend l'activation rejouable sans risque.
  if (existing && existing.last_transaction_id === transaction.id) {
    await setPlan(env, transaction);
    return existing.current_period_end;
  }

  const now = Date.now();
  const previousEnd = existing ? Date.parse(existing.current_period_end) : NaN;
  // Un abonnement résilié mais encore dans sa période est renouvelé (et donc réactivé) comme un actif.
  const renewing = (existing?.status === "active" || existing?.status === "cancelled") && existing.plan === transaction.plan && previousEnd > now;
  const start = renewing ? previousEnd : now;
  const currentPeriodEnd = new Date(start + periodDays(transaction.plan, transaction.period ?? "monthly") * 24 * 60 * 60 * 1000).toISOString();

  await env.DB.prepare(
    `INSERT INTO subscriptions (id, user_id, plan, status, current_period_end, last_transaction_id) VALUES (?, ?, ?, 'active', ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET plan = excluded.plan, status = 'active', cancelled_at = NULL, current_period_end = excluded.current_period_end,
       last_transaction_id = excluded.last_transaction_id, updated_at = datetime('now')`
  )
    .bind(crypto.randomUUID(), transaction.user_id, transaction.plan, currentPeriodEnd, transaction.id)
    .run();

  await setPlan(env, transaction);
  return currentPeriodEnd;
}

// Le forfait affiché vit dans db-users (worker user) : on lui demande de le mettre à jour. Une réponse en erreur
// lève une exception pour que l'appelant puisse réessayer plus tard (Chariow : cron de rattrapage).
export async function setPlan(env: Env, transaction: Pick<TransactionRow, "user_id" | "plan">): Promise<void> {
  const res = await env.USER.fetch("https://internal/internal/set-plan", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ userId: transaction.user_id, plan: transaction.plan }),
  });
  if (!res.ok) throw new Error(`set-plan : HTTP ${res.status}`);
}

// Email de confirmation et reçu. Le paiement est déjà encaissé et le forfait activé : un échec d'envoi ne doit
// jamais faire échouer le webhook (le fournisseur le rejouerait), on le journalise seulement.
export async function sendReceipt(env: Env, transaction: TransactionRow, periodEnd: string): Promise<void> {
  try {
    const contactRes = await env.USER.fetch(`https://internal/internal/user-contact?userId=${transaction.user_id}`, {
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
    });
    if (!contactRes.ok) throw new Error(`user-contact : HTTP ${contactRes.status}`);
    const contact = await contactRes.json<{ email: string; firstName: string | null }>();

    const mailRes = await env.NOTIFICATION.fetch("https://internal/send-payment-confirmation", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: contact.email,
        firstName: contact.firstName,
        plan: transaction.plan,
        period: transaction.period ?? "monthly",
        amount: transaction.amount,
        periodEnd,
        reference: transaction.id,
        paidAt: new Date().toISOString(),
      }),
    });
    if (!mailRes.ok) throw new Error(`send-payment-confirmation : HTTP ${mailRes.status}`);
  } catch (err) {
    console.log(JSON.stringify({ level: "error", worker: "payment", transactionId: transaction.id, message: `Reçu non envoyé : ${String(err)}` }));
  }
}
