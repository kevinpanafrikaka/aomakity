import type { AuthedUser, Env, InitiateRequest } from "./types";
import { PLAN_PRICES, periodLabel } from "./plans";
import { ChapChapPayError, createEcommerceOperation } from "./chapchappay-client";
import { initiateChariow } from "./chariow";

// Passe par api-gateway depuis le 25/12/2026 : payment n'a plus d'adresse workers.dev publique.
const CALLBACK_URL = "https://api.aomakity.com/webhooks/chapchappay";

export async function initiate(env: Env, auth: AuthedUser, body: InitiateRequest, customerIp: string | null = null): Promise<Response> {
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
        { ok: false, error: { code: "organisation_incomplete", message: "Décris ton organisation avant de souscrire le forfait Nimba" } },
        { status: 403 }
      );
    }
  }

  const period = body.period ?? "monthly";
  if (period !== "monthly" && period !== "annual") {
    return Response.json({ ok: false, error: { code: "bad_request", message: "period doit être 'monthly' ou 'annual'" } }, { status: 400 });
  }

  // Bascule Chariow (09/12/2026) : le prix est celui du produit Chariow, pas PLAN_PRICES.
  if (env.PAYMENT_PROVIDER === "chariow") {
    return initiateChariow(env, auth.userId, auth.companyId, body.plan, period, body.phone, customerIp);
  }

  const amount = PLAN_PRICES[body.plan][period];
  // order_id chez ChapChapPay — doit être alphanumérique/-/_, 4-64 caractères ; un UUID
  // convient, et sert aussi à retrouver la transaction depuis le webhook (voir webhook.ts).
  const transactionId = crypto.randomUUID();

  await env.DB.prepare(
    `INSERT INTO transactions (id, user_id, company_id, plan, period, amount, currency, status) VALUES (?, ?, ?, ?, ?, ?, 'GNF', 'pending')`
  )
    .bind(transactionId, auth.userId, auth.companyId, body.plan, period, amount)
    .run();

  try {
    const { operationId, paymentUrl } = await createEcommerceOperation(
      env,
      amount,
      transactionId,
      `Abonnement AOMakity — Forfait ${body.plan === "entreprise" ? "Nimba" : "Nakry"} (${periodLabel(body.plan, period)})`,
      CALLBACK_URL,
      // Le client revient sur le site : la page de retour interroge /status avec cet identifiant.
      `${env.FRONTEND_URL}/paiement/retour?transactionId=${transactionId}`,
      `${env.FRONTEND_URL}/abonnement?plan=${body.plan}&period=${period}&annule=1`
    );

    await env.DB.prepare(`UPDATE transactions SET provider_ref = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(operationId, transactionId)
      .run();

    return Response.json({ ok: true, transactionId, paymentUrl });
  } catch (err) {
    await env.DB.prepare(`UPDATE transactions SET status = 'failed', updated_at = datetime('now') WHERE id = ?`)
      .bind(transactionId)
      .run();
    // Détail technique dans le journal seulement ; le client reçoit un message lisible, sans charge JSON brute.
    console.log(JSON.stringify({ level: "error", worker: "payment", transactionId, message: String(err) }));
    const message =
      err instanceof ChapChapPayError && err.status >= 400 && err.status < 500 && err.providerMessage
        ? err.providerMessage
        : "Le service de paiement est momentanément indisponible. Réessaie dans quelques minutes.";
    return Response.json({ ok: false, error: { code: "provider_error", message } }, { status: 502 });
  }
}
