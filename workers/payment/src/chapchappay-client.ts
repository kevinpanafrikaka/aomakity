import type { Env } from "./types";

// Doc officielle consultée le 24/09/2026 (guide + référence API Redocly, copiée par Kevin
// depuis son tableau de bord). Aucune signature HMAC requise sur /ecommerce/create — elle
// n'est exigée que pour PULL/PUSH/Payout (pas utilisés ici) et pour les webhooks entrants
// (voir webhook.ts).
const BASE_URL = "https://chapchappay.com/api";

export interface CreateEcommerceOperationResult {
  operationId: string;
  paymentUrl: string;
}

export async function createEcommerceOperation(
  env: Env,
  amount: number,
  orderId: string,
  description: string,
  callbackUrl: string,
  returnUrl: string,
  cancelUrl: string
): Promise<CreateEcommerceOperationResult> {
  const response = await fetch(`${BASE_URL}/ecommerce/create`, {
    method: "POST",
    headers: {
      "CCP-Api-Key": env.CHAPCHAPPAY_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount,
      order_id: orderId,
      description,
      callback_url: callbackUrl,
      return_url: returnUrl,
      cancel_url: cancelUrl,
    }),
  });

  if (!response.ok) {
    throw new Error(`ChapChapPay : HTTP ${response.status} — ${await response.text()}`);
  }

  const data = await response.json<{ operation_id: string; payment_url: string }>();
  return { operationId: data.operation_id, paymentUrl: data.payment_url };
}
