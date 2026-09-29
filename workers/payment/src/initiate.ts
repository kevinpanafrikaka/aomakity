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

  // CDC §5.1 : un abonnement payant ne doit pas s'activer tant que l'email n'est pas
  // vérifié — payment n'a pas d'accès direct à db-users, d'où cet appel à user.
  const verifiedRes = await env.USER.fetch(`https://internal/internal/email-verified?userId=${auth.userId}`, {
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
  });
  const { verified } = await verifiedRes.json<{ verified: boolean }>();
  if (!verified) {
    return Response.json(
      { ok: false, error: { code: "email_not_verified", message: "Vérifie ton email avant de souscrire un abonnement" } },
      { status: 403 }
    );
  }

  // Forfait Entreprise : le profil Organisation doit être complet (docs/formulaire-profil.md).
  if (body.plan === "entreprise") {
    const orgRes = await env.USER.fetch(`https://internal/internal/organisation-complete?userId=${auth.userId}`, {
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
    });
    const { complete } = await orgRes.json<{ complete: boolean }>();
    if (!complete) {
      return Response.json(
        { ok: false, error: { code: "organisation_incomplete", message: "Décris ton organisation avant de souscrire le forfait Entreprise" } },
        { status: 403 }
      );
    }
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
