import type { AuthedUser, Env, InitiateRequest } from "./types";
import { PLAN_PRICES } from "./plans";
import { createEcommerceOperation } from "./chapchappay-client";

const CALLBACK_URL = "https://payment.makony.workers.dev/webhooks/chapchappay";
// Placeholder — à remplacer par la vraie page de retour une fois le frontend construit.
const RETURN_URL = "https://makony.paanahub.com/payment/return";

export async function initiate(env: Env, auth: AuthedUser, body: InitiateRequest): Promise<Response> {
  if (body.plan !== "pro" && body.plan !== "entreprise") {
    return Response.json({ ok: false, error: { code: "bad_request", message: "plan doit être 'pro' ou 'entreprise'" } }, { status: 400 });
  }

  const amount = PLAN_PRICES[body.plan];
  // order_id chez ChapChapPay — doit être alphanumérique/-/_, 4-64 caractères ; un UUID
  // convient, et sert aussi à retrouver la transaction depuis le webhook (voir webhook.ts).
  const transactionId = crypto.randomUUID();

  await env.DB.prepare(
    `INSERT INTO transactions (id, user_id, company_id, plan, amount, currency, status) VALUES (?, ?, ?, ?, ?, 'GNF', 'pending')`
  )
    .bind(transactionId, auth.userId, auth.companyId, body.plan, amount)
    .run();

  try {
    const { operationId, paymentUrl } = await createEcommerceOperation(
      env,
      amount,
      transactionId,
      `Abonnement Makony — Plan ${body.plan}`,
      CALLBACK_URL,
      RETURN_URL,
      RETURN_URL
    );

    await env.DB.prepare(`UPDATE transactions SET provider_ref = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(operationId, transactionId)
      .run();

    return Response.json({ ok: true, transactionId, paymentUrl });
  } catch (err) {
    await env.DB.prepare(`UPDATE transactions SET status = 'failed', updated_at = datetime('now') WHERE id = ?`)
      .bind(transactionId)
      .run();
    return Response.json({ ok: false, error: { code: "provider_error", message: String(err) } }, { status: 502 });
  }
}
