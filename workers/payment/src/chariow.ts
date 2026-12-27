import { applySale, findOrder } from "./aom-orders";
import { log } from "./aom";
import { getSale } from "./chariow-client";
import { verifySignature } from "./hmac";
import type { Env } from "./types";

interface PulsePayload {
  event?: string;
  sale?: { id?: string; custom_metadata?: Record<string, unknown> | null } | null;
}

// Réception d'un Pulse Chariow. Le contenu n'est pas cru sur parole : on relit la vente chez Chariow (aom-orders.ts).
// Chariow DÉSACTIVE le Pulse après 5 échecs d'une même livraison : on répond donc 200 à tout ce qui est correctement signé,
// même en cas d'erreur chez nous (journalisée, reprise par le cron de 15 min). Seule une signature invalide reçoit 401.
export async function handleChariowWebhook(env: Env, request: Request): Promise<Response> {
  // Corps BRUT d'abord : la signature est calculée sur ces octets exacts (relire après JSON.parse la casserait).
  const rawBody = await request.text();
  await env.DB.prepare(`INSERT INTO webhooks_log (id, provider, payload) VALUES (?, 'chariow', ?)`)
    .bind(crypto.randomUUID(), rawBody)
    .run();

  const header = request.headers.get("x-chariow-signature") ?? "";
  const received = header.startsWith("sha256=") ? header.slice("sha256=".length) : "";
  if (!env.CHARIOW_WEBHOOK_SECRET || !received || !(await verifySignature(env.CHARIOW_WEBHOOK_SECRET, rawBody, received.toLowerCase()))) {
    log("warn", "Pulse refusé : signature absente ou invalide");
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Signature invalide" } }, { status: 401 });
  }

  try {
    const payload = JSON.parse(rawBody) as PulsePayload;
    const event = payload.event ?? request.headers.get("x-pulse-event") ?? "";
    const saleId = payload.sale?.id ?? null;
    const deliveryId = request.headers.get("x-pulse-delivery-id");
    if (deliveryId) {
      await env.DB.prepare(`INSERT OR IGNORE INTO chariow_deliveries (delivery_id, event, sale_id) VALUES (?, ?, ?)`)
        .bind(deliveryId, event, saleId)
        .run();
    }
    if (!saleId || !event.endsWith(".sale")) return Response.json({ ok: true, ignored: true });

    const order = await findOrder(env, saleId, payload.sale?.custom_metadata?.aom_order_id);
    if (!order) {
      // Vente faite hors d'AOMakity (autre produit de la boutique) : rien à faire.
      log("warn", "Pulse pour une vente inconnue", { saleId, event });
      return Response.json({ ok: true, ignored: true });
    }
    if (order.status === "credited") return Response.json({ ok: true });
    return Response.json({ ok: true, outcome: await applySale(env, order, await getSale(env, saleId)) });
  } catch (err) {
    log("error", "Pulse reçu mais non traité (le cron reprendra)", { message: String(err) });
    return Response.json({ ok: true, deferred: true });
  }
}
