import type { Env, TransactionRow } from "./types";
import { activateSubscription, sendReceipt } from "./activate";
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
