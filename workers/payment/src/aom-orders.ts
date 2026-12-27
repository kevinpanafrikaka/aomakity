import { balanceOf, fail, formatAom, log, move, UNITS } from "./aom";
import { ChariowError, createCheckout, getSale, type ChariowSale } from "./chariow-client";
import type { AuthedUser, Env } from "./types";

// Achat d'AOM par Chariow (décisions de Kevin du 27/12/2026) : 4 packs, 1 AOM = 10 000 GNF, avec des AOM offerts sur les deux
// plus gros. Chariow fixe le prix de chaque produit : ceux d'ici ne servent qu'à l'affichage et doivent être les mêmes. Le
// montant enregistré est celui de la vente Chariow. Pas de pack au-dessus de 999 999 GNF (limite Chariow).
//
// Cycle d'une commande : pending (page de paiement ouverte) → paid (Chariow confirme) → credited (AOM versés, reçu envoyé).
// Le webhook n'est qu'une sonnette : la vente est toujours relue chez Chariow. Le cron de 15 min fait la même relecture.

export type Pack = 6 | 15 | 30 | 100;
export const PACKS: Record<Pack, { bonus: number; price: number }> = {
  6: { bonus: 0, price: 60_000 },
  15: { bonus: 0, price: 150_000 },
  30: { bonus: 3, price: 300_000 },
  100: { bonus: 10, price: 990_000 },
};
const PACK_LIST: Pack[] = [6, 15, 30, 100];

interface OrderRow {
  id: string;
  user_id: string;
  pack: Pack;
  units: number;
  product_id: string;
  amount: number;
  currency: string;
  status: "pending" | "paid" | "credited" | "failed";
  provider_ref: string | null;
  receipt_number: string | null;
  created_at: string;
}

function productFor(env: Env, pack: Pack): string | null {
  const id = { 6: env.CHARIOW_PRODUCT_AOM_6, 15: env.CHARIOW_PRODUCT_AOM_15, 30: env.CHARIOW_PRODUCT_AOM_30, 100: env.CHARIOW_PRODUCT_AOM_100 }[pack]?.trim();
  return id ? id : null;
}

// Numéro exigé par Chariow : seulement les mobiles guinéens (« +2246XXXXXXXX » du profil ou « 6XXXXXXXX » saisi).
export function guineanMobile(input: string | null | undefined): string | null {
  if (!input) return null;
  const m = /^(?:\+?224)?(6\d{8})$/.exec(input.replace(/[\s.\-()]/g, ""));
  return m ? m[1]! : null;
}

// GET /aom/packs : public (page Tarifs).
export function listPacks(env: Env): Response {
  return Response.json({
    ok: true,
    packs: PACK_LIST.map((pack) => ({ pack, ...PACKS[pack], available: productFor(env, pack) !== null && !!env.CHARIOW_API_KEY })),
  });
}

interface Contact {
  email: string;
  fullFirstName: string | null;
  lastName: string | null;
  phone: string | null;
}

async function contactOf(env: Env, userId: string): Promise<Contact> {
  const res = await env.USER.fetch(`https://internal/internal/user-contact?userId=${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
  });
  if (!res.ok) throw new Error(`user-contact : HTTP ${res.status}`);
  return res.json<Contact>();
}

// POST /aom/buy {pack, phone?} : ouvre la page de paiement Chariow.
export async function buyPack(env: Env, auth: AuthedUser, body: { pack?: unknown; phone?: unknown }, customerIp: string | null): Promise<Response> {
  const pack = Number(body.pack) as Pack;
  if (!PACK_LIST.includes(pack)) return fail(400, "invalid_pack", "Pack inconnu.");
  const productId = productFor(env, pack);
  if (!productId || !env.CHARIOW_API_KEY) {
    log("error", "Produit Chariow du pack non configuré", { pack });
    return fail(503, "provider_not_configured", "La recharge n'est pas encore ouverte. Réessaie plus tard.");
  }

  let contact: Contact;
  try {
    contact = await contactOf(env, auth.userId);
  } catch {
    return fail(502, "provider_error", "Impossible de lire ton profil. Réessaie dans un instant.");
  }
  const phone = guineanMobile(typeof body.phone === "string" ? body.phone : null) ?? guineanMobile(contact.phone);
  if (!phone) return fail(400, "phone_required", "Indique ton numéro de mobile guinéen (9 chiffres, commence par 6) pour payer par Mobile Money.");

  const orderId = crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO aom_orders (id, user_id, pack, units, product_id, amount) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(orderId, auth.userId, pack, (pack + PACKS[pack].bonus) * UNITS, productId, PACKS[pack].price)
    .run();
  try {
    const checkout = await createCheckout(env, {
      productId,
      email: contact.email,
      firstName: contact.fullFirstName || "Client",
      lastName: contact.lastName || "AOMakity",
      phoneNumber: phone,
      phoneCountry: "GN",
      redirectUrl: `${env.FRONTEND_URL}/app/solde?commande=${orderId}`,
      metadata: { aom_order_id: orderId, pack: String(pack) },
      customerIp,
    });
    if (checkout.step === "already_purchased" || !checkout.checkoutUrl) {
      // Produit réglé en « achat unique » chez Chariow : il doit être rachetable.
      log("error", "Chariow n'a pas renvoyé de page de paiement", { orderId, step: checkout.step });
      await env.DB.prepare(`UPDATE aom_orders SET status = 'failed', updated_at = datetime('now') WHERE id = ?`).bind(orderId).run();
      return fail(502, "provider_error", "Le paiement n'a pas pu être ouvert. Écris-nous si le problème continue.");
    }
    await env.DB.prepare(
      `UPDATE aom_orders SET provider_ref = ?, amount = COALESCE(?, amount), currency = COALESCE(?, currency), updated_at = datetime('now') WHERE id = ?`
    )
      .bind(checkout.saleId, checkout.amount.value, checkout.amount.currency, orderId)
      .run();
    return Response.json({ ok: true, orderId, paymentUrl: checkout.checkoutUrl });
  } catch (err) {
    await env.DB.prepare(`UPDATE aom_orders SET status = 'failed', updated_at = datetime('now') WHERE id = ?`).bind(orderId).run();
    log("error", "Création du paiement Chariow refusée", { orderId, message: String(err) });
    const message =
      err instanceof ChariowError && err.status >= 400 && err.status < 500 && err.providerMessage
        ? err.providerMessage
        : "Le service de paiement est momentanément indisponible. Réessaie dans quelques minutes.";
    return fail(502, "provider_error", message);
  }
}

// GET /aom/order?id= : état d'une commande (retour de la page de paiement). « paid » = payé, versement en cours.
export async function getOrder(env: Env, auth: AuthedUser, orderId: string): Promise<Response> {
  const order = await env.DB.prepare(`SELECT * FROM aom_orders WHERE id = ? AND user_id = ?`).bind(orderId, auth.userId).first<OrderRow>();
  if (!order) return fail(404, "not_found", "Commande introuvable.");
  return Response.json({
    ok: true,
    order: { id: order.id, pack: order.pack, units: order.units, amount: order.amount, status: order.status, receiptNumber: order.receipt_number },
  });
}

// GET /aom/orders : historique des recharges, avec le numéro de reçu.
export async function listOrders(env: Env, auth: AuthedUser): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT id, pack, units, amount, currency, status, receipt_number, created_at FROM aom_orders
     WHERE user_id = ? AND status IN ('paid', 'credited') ORDER BY created_at DESC LIMIT 50`
  )
    .bind(auth.userId)
    .all();
  return Response.json({ ok: true, orders: results });
}

// Commande liée à une vente Chariow (webhook) : par identifiant de vente, sinon par nos métadonnées.
export async function findOrder(env: Env, saleId: string, metaOrderId: unknown): Promise<OrderRow | null> {
  return (
    (await env.DB.prepare(`SELECT * FROM aom_orders WHERE provider_ref = ?`).bind(saleId).first<OrderRow>()) ??
    (typeof metaOrderId === "string" ? await env.DB.prepare(`SELECT * FROM aom_orders WHERE id = ?`).bind(metaOrderId).first<OrderRow>() : null)
  );
}

const PAID = new Set(["completed", "settled"]);
const DEAD = new Set(["failed", "abandoned"]);

export async function applySale(env: Env, order: OrderRow, sale: ChariowSale): Promise<string> {
  if (order.status === "credited") return "already_done";
  if (PAID.has(sale.status)) {
    if (sale.productIds.length > 0 && !sale.productIds.includes(order.product_id)) {
      log("error", "Vente payée mais produit inattendu : AOM bloqués, à vérifier à la main", { orderId: order.id, saleId: sale.id, expected: order.product_id, got: sale.productIds });
      return "wrong_product";
    }
    // « failed » compris : un client peut payer après un premier essai abandonné, et Chariow fait foi.
    await env.DB.prepare(
      `UPDATE aom_orders SET status = 'paid', amount = COALESCE(?, amount), currency = COALESCE(?, currency), updated_at = datetime('now')
       WHERE id = ? AND status IN ('pending', 'failed')`
    )
      .bind(sale.amount.value, sale.amount.currency, order.id)
      .run();
    return deliver(env, order.id);
  }
  if (DEAD.has(sale.status)) {
    await env.DB.prepare(`UPDATE aom_orders SET status = 'failed', updated_at = datetime('now') WHERE id = ? AND status = 'pending'`).bind(order.id).run();
    return "failed";
  }
  return "still_pending";
}

// Verse les AOM d'une commande payée. Le versement et le passage en « credited » sont dans la même transaction, et la référence
// du journal est la commande : rejouable sans jamais verser deux fois.
export async function deliver(env: Env, orderId: string): Promise<string> {
  const order = await env.DB.prepare(`SELECT * FROM aom_orders WHERE id = ?`).bind(orderId).first<OrderRow>();
  if (!order || order.status !== "paid") return order?.status === "credited" ? "already_done" : "not_paid";
  const outcome = await move(
    env,
    { userId: order.user_id, delta: order.units, reason: "purchase", ref: order.id, label: `Pack de ${order.pack} AOM` },
    [env.DB.prepare(`UPDATE aom_orders SET status = 'credited', credited_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).bind(order.id)]
  );
  if (outcome !== "done") return "already_done";
  log("info", "AOM versés", { orderId: order.id, units: order.units });
  await sendReceipt(env, order);
  return "credited";
}

// Numéro de reçu continu par année : AOM-2027-00001. UPDATE … RETURNING garantit qu'aucun numéro n'est donné deux fois.
async function nextReceiptNumber(env: Env): Promise<string> {
  const year = new Date().getUTCFullYear();
  await env.DB.prepare(`INSERT OR IGNORE INTO receipt_counters (year, last) VALUES (?, 0)`).bind(year).run();
  const row = await env.DB.prepare(`UPDATE receipt_counters SET last = last + 1 WHERE year = ? RETURNING last`).bind(year).first<{ last: number }>();
  return `AOM-${year}-${String(row?.last ?? 0).padStart(5, "0")}`;
}

// Reçu numéroté par email. Un échec est journalisé sans toucher aux AOM déjà versés.
async function sendReceipt(env: Env, order: OrderRow): Promise<void> {
  try {
    const receiptNumber = await nextReceiptNumber(env);
    await env.DB.prepare(`UPDATE aom_orders SET receipt_number = ? WHERE id = ?`).bind(receiptNumber, order.id).run();
    const [contact, company] = await Promise.all([
      contactOf(env, order.user_id),
      env.USER.fetch(`https://internal/internal/company-status?userId=${encodeURIComponent(order.user_id)}`, {
        headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
      }).then((r) => (r.ok ? r.json<{ name: string | null; city: string | null; nif: string | null }>() : null)),
    ]);
    const mail = await env.NOTIFICATION.fetch("https://internal/send-aom-receipt", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: contact.email,
        receiptNumber,
        paidAt: new Date().toISOString(),
        clientName: company?.name ?? ([contact.fullFirstName, contact.lastName].filter(Boolean).join(" ") || contact.email),
        clientCity: company?.city ?? null,
        clientNif: company?.nif ?? null,
        pack: order.pack,
        bonus: PACKS[order.pack].bonus,
        amount: order.amount,
        balance: formatAom(await balanceOf(env, order.user_id)),
      }),
    });
    if (!mail.ok) throw new Error(`send-aom-receipt : HTTP ${mail.status}`);
  } catch (err) {
    log("error", "Reçu non envoyé", { orderId: order.id, message: String(err) });
  }
}

// Cron de 15 min : verse les commandes payées restées en route, relit chez Chariow celles en attente (créées il y a plus de
// 5 min, pour laisser le webhook arriver), et abandonne après 72 h.
export async function reconcileOrders(env: Env): Promise<{ checked: number; credited: number }> {
  let credited = 0;
  const { results: paid } = await env.DB.prepare(`SELECT id FROM aom_orders WHERE status = 'paid' LIMIT 30`).all<{ id: string }>();
  for (const { id } of paid) {
    try {
      if ((await deliver(env, id)) === "credited") credited++;
    } catch (err) {
      log("error", "Versement impossible", { orderId: id, message: String(err) });
    }
  }
  const { results } = await env.DB.prepare(
    `SELECT * FROM aom_orders WHERE status = 'pending' AND provider_ref IS NOT NULL AND provider_ref <> ''
       AND created_at < datetime('now', '-5 minutes') AND created_at > datetime('now', '-72 hours')
     ORDER BY created_at DESC LIMIT 30`
  ).all<OrderRow>();
  for (const order of results) {
    try {
      if ((await applySale(env, order, await getSale(env, order.provider_ref as string))) === "credited") credited++;
    } catch (err) {
      log("error", "Rattrapage impossible pour cette commande", { orderId: order.id, message: String(err) });
    }
  }
  await env.DB.prepare(
    `UPDATE aom_orders SET status = 'failed', updated_at = datetime('now') WHERE status = 'pending' AND created_at < datetime('now', '-72 hours')`
  ).run();
  return { checked: paid.length + results.length, credited };
}
