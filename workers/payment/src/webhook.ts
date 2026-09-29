import type { Env, TransactionRow } from "./types";
import { PERIOD_DAYS } from "./plans";
import { verifySignature } from "./hmac";

interface ChapChapPayWebhookPayload {
  order_id: string;
  operation_id: string;
  amount: number;
  status: { code: string; description: string };
}

const FAILURE_CODES = new Set(["failed", "canceled", "error", "expired"]);

async function logRawWebhook(env: Env, rawBody: string): Promise<void> {
  await env.DB.prepare(`INSERT INTO webhooks_log (id, provider, payload) VALUES (?, 'chapchappay', ?)`)
    .bind(crypto.randomUUID(), rawBody)
    .run();
}

async function activateSubscription(env: Env, transaction: TransactionRow): Promise<string> {
  // Renouvellement du même forfait encore actif : la nouvelle période s'ajoute à la fin de la précédente (le
  // client ne perd pas les jours restants). Changement de forfait ou abonnement expiré : elle part de maintenant.
  const existing = await env.DB.prepare(`SELECT plan, status, current_period_end FROM subscriptions WHERE user_id = ?`)
    .bind(transaction.user_id)
    .first<{ plan: string; status: string; current_period_end: string }>();
  const now = Date.now();
  const previousEnd = existing ? Date.parse(existing.current_period_end) : NaN;
  // Un abonnement résilié mais encore dans sa période est renouvelé (et donc réactivé) comme un actif.
  const renewing = (existing?.status === "active" || existing?.status === "cancelled") && existing.plan === transaction.plan && previousEnd > now;
  const start = renewing ? previousEnd : now;
  const currentPeriodEnd = new Date(start + PERIOD_DAYS[transaction.period ?? "monthly"] * 24 * 60 * 60 * 1000).toISOString();

  await env.DB.prepare(
    `INSERT INTO subscriptions (id, user_id, plan, status, current_period_end) VALUES (?, ?, ?, 'active', ?)
     ON CONFLICT(user_id) DO UPDATE SET plan = excluded.plan, status = 'active', cancelled_at = NULL, current_period_end = excluded.current_period_end, updated_at = datetime('now')`
  )
    .bind(crypto.randomUUID(), transaction.user_id, transaction.plan, currentPeriodEnd)
    .run();

  await env.USER.fetch("https://internal/internal/set-plan", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ userId: transaction.user_id, plan: transaction.plan }),
  });

  return currentPeriodEnd;
}

// Email de confirmation et reçu. Le paiement est déjà encaissé et le forfait activé : un échec d'envoi ne doit
// jamais faire échouer le webhook (ChapChapPay le rejouerait), on le journalise seulement.
async function sendReceipt(env: Env, transaction: TransactionRow, periodEnd: string): Promise<void> {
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

// Important : la signature HMAC se calcule sur les bytes bruts du corps HTTP — on lit le
// texte brut AVANT tout JSON.parse (re-sérialiser produirait des bytes différents et
// invaliderait la signature, comme prévenu dans la doc ChapChapPay).
export async function handleWebhook(env: Env, request: Request): Promise<Response> {
  const rawBody = await request.text();
  await logRawWebhook(env, rawBody);

  const signature = request.headers.get("CCP-HMAC-Signature");
  if (!signature || !(await verifySignature(env.CHAPCHAPPAY_ENCRYPTION_PASSWORD, rawBody, signature))) {
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Signature invalide" } }, { status: 401 });
  }

  let payload: ChapChapPayWebhookPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ ok: false, error: { code: "bad_request", message: "Payload JSON invalide" } }, { status: 400 });
  }

  // order_id = notre transactionId, qu'on a nous-mêmes fourni à la création (initiate.ts).
  const transaction = await env.DB.prepare(`SELECT * FROM transactions WHERE id = ?`).bind(payload.order_id).first<TransactionRow>();
  if (!transaction) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Transaction introuvable" } }, { status: 404 });
  }

  // "success" est définitif (doc ChapChapPay, section Webhooks/Notifications multiples) —
  // un statut ultérieur (ex: retry après un premier échec) ne doit jamais l'écraser.
  if (transaction.status === "success") {
    return Response.json({ ok: true });
  }

  const statusCode = payload.status.code;
  if (statusCode === "success") {
    await env.DB.prepare(`UPDATE transactions SET status = 'success', provider_ref = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(payload.operation_id, transaction.id)
      .run();
    const activated = { ...transaction, status: "success" as const };
    const periodEnd = await activateSubscription(env, activated);
    await sendReceipt(env, activated, periodEnd);
  } else if (FAILURE_CODES.has(statusCode)) {
    await env.DB.prepare(`UPDATE transactions SET status = 'failed', updated_at = datetime('now') WHERE id = ?`)
      .bind(transaction.id)
      .run();
  }
  // "new"/"pending" — état transitoire, rien à faire tant que ChapChapPay ne confirme pas.

  return Response.json({ ok: true });
}
