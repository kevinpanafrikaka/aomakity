import type { AuthedUser, Env } from "./types";
import { ChariowError, createCheckout, type ChariowSale } from "./chariow-client";
import { guineanMobile } from "./chariow";

// Achat de crédits de l'Espace émetteur par Chariow (décisions de Kevin du 25/12/2026).
// Packs (Kevin, 25/12/2026) : 1 crédit = 250 000 GNF, 2 = 475 000 (−5 %), 4 = 900 000 (−10 %). Pas de pack plus gros :
// Chariow refuse tout prix au-dessus de 999 999 GNF (constaté par Kevin le 25/12/2026).
// Lancement : −50 % sur tous les packs du 12/01 au 07/02/2027 (vars ISSUER_LAUNCH_*), vendus comme 3 produits Chariow « Lancement » distincts, retirés ensuite.
// Chariow fixe le prix de chaque produit : les prix ci-dessous ne servent qu'à l'AFFICHAGE et doivent être les mêmes que
// ceux des produits Chariow. Le montant enregistré est celui de la vente Chariow.
//
// Cycle d'une commande : pending (page de paiement ouverte) → paid (Chariow confirme) → credited (crédits versés par le
// worker issuer, reçu envoyé). Si le versement échoue (issuer indisponible), la commande reste « paid » et le cron de
// rattrapage réessaie : issuer refuse de créditer deux fois la même commande.

export type Pack = 1 | 2 | 4;
// launchPrice : prix du produit Chariow « Lancement », écrit en clair (un arrondi peut s'écarter de la moitié exacte).
export const PACKS: Record<Pack, { credits: number; price: number; launchPrice: number }> = {
  1: { credits: 1, price: 250_000, launchPrice: 125_000 },
  2: { credits: 2, price: 475_000, launchPrice: 240_000 },
  4: { credits: 4, price: 900_000, launchPrice: 450_000 },
};

interface CreditOrderRow {
  id: string;
  user_id: string;
  org_id: string;
  pack: Pack;
  launch: number;
  credits: number;
  product_id: string;
  amount: number;
  currency: string;
  status: "pending" | "paid" | "credited" | "failed";
  provider_ref: string | null;
  receipt_number: string | null;
  created_at: string;
}

interface IssuerOrg {
  id: string;
  name: string;
  status: string;
  email: string;
  address: string | null;
  nif: string | null;
  city: string | null;
}

function log(level: "info" | "warn" | "error", message: string, extra: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ level, worker: "payment", feature: "issuer-credits", message, ...extra }));
}

function fail(status: number, code: string, message: string): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

// Période de lancement (−50 %), dates incluses, heure de Conakry (= UTC).
export function launchActive(env: Env, now = Date.now()): boolean {
  const start = Date.parse(`${env.ISSUER_LAUNCH_START ?? ""}T00:00:00Z`);
  const end = Date.parse(`${env.ISSUER_LAUNCH_END ?? ""}T23:59:59.999Z`);
  return Number.isFinite(start) && Number.isFinite(end) && now >= start && now <= end;
}

function productFor(env: Env, pack: Pack, launch: boolean): string | null {
  const id = launch
    ? { 1: env.CHARIOW_PRODUCT_CREDITS_LAUNCH_1, 2: env.CHARIOW_PRODUCT_CREDITS_LAUNCH_2, 4: env.CHARIOW_PRODUCT_CREDITS_LAUNCH_4 }[pack]
    : { 1: env.CHARIOW_PRODUCT_CREDITS_1, 2: env.CHARIOW_PRODUCT_CREDITS_2, 4: env.CHARIOW_PRODUCT_CREDITS_4 }[pack];
  return id?.trim() ? id.trim() : null;
}

async function issuerOrg(env: Env, userId: string): Promise<IssuerOrg | null> {
  const res = await env.ISSUER.fetch(`https://issuer/internal/org?userId=${encodeURIComponent(userId)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`issuer /internal/org : HTTP ${res.status}`);
  return (await res.json<{ organisation: IssuerOrg }>()).organisation;
}

// GET /credits/packs : packs à afficher, avec le prix du moment (lancement ou normal) et le prix normal barré.
export function listPacks(env: Env): Response {
  const launch = launchActive(env);
  const packs = (Object.keys(PACKS) as unknown as Pack[]).map((key) => {
    const pack = Number(key) as Pack;
    const { credits, price, launchPrice } = PACKS[pack];
    return {
      pack,
      credits,
      price: launch ? launchPrice : price,
      regularPrice: price,
      unitPrice: Math.round((launch ? launchPrice : price) / credits),
      available: productFor(env, pack, launch) !== null && !!env.CHARIOW_API_KEY,
    };
  });
  return Response.json({
    ok: true,
    launch: launch ? { until: env.ISSUER_LAUNCH_END, discount: 50 } : null,
    packs,
  });
}

// POST /credits/initiate {pack, phone?} : ouvre la page de paiement Chariow pour un pack.
export async function initiateCredits(env: Env, auth: AuthedUser, body: { pack?: unknown; phone?: string }, customerIp: string | null): Promise<Response> {
  const pack = Number(body.pack) as Pack;
  if (!(pack in PACKS)) return fail(400, "invalid_pack", "Pack inconnu (1, 2 ou 4 crédits).");

  const org = await issuerOrg(env, auth.userId);
  if (!org) return fail(404, "no_organisation", "Crée d'abord ton organisation émettrice.");
  if (org.status !== "approved") return fail(403, "org_not_approved", "Ton organisation doit être vérifiée par AOMakity avant d'acheter des crédits.");

  const launch = launchActive(env);
  const productId = productFor(env, pack, launch);
  if (!productId || !env.CHARIOW_API_KEY) {
    log("error", "Produit Chariow des crédits non configuré", { pack, launch });
    return fail(503, "provider_not_configured", "L'achat de crédits n'est pas encore ouvert. Réessaie plus tard.");
  }

  const contactRes = await env.USER.fetch(`https://internal/internal/user-contact?userId=${auth.userId}`, {
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
  });
  if (!contactRes.ok) return fail(502, "provider_error", "Impossible de lire ton profil. Réessaie dans un instant.");
  const contact = await contactRes.json<{ email: string; fullFirstName: string | null; lastName: string | null; phone: string | null }>();
  const phone = guineanMobile(body.phone) ?? guineanMobile(contact.phone);
  if (!phone) return fail(400, "phone_required", "Indique ton numéro de mobile guinéen (9 chiffres, commence par 6) pour payer par Mobile Money.");

  const orderId = crypto.randomUUID();
  const { credits, price, launchPrice } = PACKS[pack];
  await env.DB.prepare(
    `INSERT INTO credit_orders (id, user_id, org_id, pack, launch, credits, product_id, amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(orderId, auth.userId, org.id, pack, launch ? 1 : 0, credits, productId, launch ? launchPrice : price)
    .run();

  try {
    const input = {
      productId,
      email: contact.email,
      firstName: contact.fullFirstName || "Client",
      lastName: contact.lastName || "AOMakity",
      phoneNumber: phone,
      phoneCountry: "GN",
      redirectUrl: `${env.FRONTEND_URL}/emetteur/credits?commande=${orderId}`,
      metadata: { credit_order_id: orderId, pack: String(pack) },
      customerIp,
    };
    const discountCode = pack === 1 && !launch ? env.CHARIOW_TEST_DISCOUNT_CODE?.trim() || undefined : undefined;
    let checkout;
    try {
      checkout = await createCheckout(env, { ...input, discountCode });
    } catch (err) {
      // Code de test épuisé, expiré ou inconnu (400/404) : on rouvre le paiement au prix normal plutôt que de bloquer l'achat.
      if (!discountCode || !(err instanceof ChariowError) || (err.status !== 400 && err.status !== 404)) throw err;
      log("warn", "Code de réduction de test refusé par Chariow : paiement au prix normal", { orderId, status: err.status });
      checkout = await createCheckout(env, input);
    }
    if (checkout.step === "already_purchased" || !checkout.checkoutUrl) {
      log("error", "Chariow n'a pas renvoyé de page de paiement", { orderId, step: checkout.step });
      await env.DB.prepare(`UPDATE credit_orders SET status = 'failed', provider_ref = ?, updated_at = datetime('now') WHERE id = ?`)
        .bind(checkout.saleId || null, orderId)
        .run();
      return fail(502, "provider_error", "Le paiement n'a pas pu être ouvert. Écris-nous si le problème continue.");
    }
    await env.DB.prepare(
      `UPDATE credit_orders SET provider_ref = ?, amount = COALESCE(?, amount), currency = COALESCE(?, currency), updated_at = datetime('now') WHERE id = ?`
    )
      .bind(checkout.saleId, checkout.amount.value, checkout.amount.currency, orderId)
      .run();
    return Response.json({ ok: true, orderId, paymentUrl: checkout.checkoutUrl });
  } catch (err) {
    await env.DB.prepare(`UPDATE credit_orders SET status = 'failed', updated_at = datetime('now') WHERE id = ?`).bind(orderId).run();
    log("error", "Création du paiement Chariow refusée", { orderId, message: String(err) });
    const message =
      err instanceof ChariowError && err.status >= 400 && err.status < 500 && err.providerMessage
        ? err.providerMessage
        : "Le service de paiement est momentanément indisponible. Réessaie dans quelques minutes.";
    return fail(502, "provider_error", message);
  }
}

// GET /credits/order?id= : état d'une commande (page de retour après paiement).
export async function getCreditOrder(env: Env, auth: AuthedUser, orderId: string): Promise<Response> {
  const order = await env.DB.prepare(`SELECT * FROM credit_orders WHERE id = ? AND user_id = ?`).bind(orderId, auth.userId).first<CreditOrderRow>();
  if (!order) return fail(404, "not_found", "Commande introuvable.");
  // « paid » = payé mais crédits pas encore versés (quelques secondes, ou le cron de rattrapage) : affiché comme en cours.
  return Response.json({
    ok: true,
    order: { id: order.id, pack: order.pack, credits: order.credits, amount: order.amount, status: order.status, receiptNumber: order.receipt_number },
  });
}

// GET /credits/orders : historique des achats de l'organisation (reçus).
export async function listCreditOrders(env: Env, auth: AuthedUser): Promise<Response> {
  const org = await issuerOrg(env, auth.userId);
  if (!org) return Response.json({ ok: true, orders: [] });
  const { results } = await env.DB.prepare(
    `SELECT id, pack, credits, amount, currency, status, receipt_number, launch, created_at, credited_at FROM credit_orders
     WHERE org_id = ? AND status IN ('paid', 'credited') ORDER BY created_at DESC LIMIT 100`
  )
    .bind(org.id)
    .all();
  return Response.json({ ok: true, orders: results });
}

// Commande liée à une vente Chariow (webhook) : par identifiant de vente, sinon par nos métadonnées.
export async function findCreditOrder(env: Env, saleId: string, metaOrderId: unknown): Promise<CreditOrderRow | null> {
  return (
    (await env.DB.prepare(`SELECT * FROM credit_orders WHERE provider_ref = ?`).bind(saleId).first<CreditOrderRow>()) ??
    (typeof metaOrderId === "string" ? await env.DB.prepare(`SELECT * FROM credit_orders WHERE id = ?`).bind(metaOrderId).first<CreditOrderRow>() : null)
  );
}

const PAID = new Set(["completed", "settled"]);
const DEAD = new Set(["failed", "abandoned"]);

// Applique l'état de la vente Chariow à la commande, puis verse les crédits si elle est payée.
export async function applyCreditSale(env: Env, order: CreditOrderRow, sale: ChariowSale): Promise<string> {
  if (order.status === "credited") return "already_done";
  if (PAID.has(sale.status)) {
    if (sale.productIds.length > 0 && !sale.productIds.includes(order.product_id)) {
      log("error", "Vente payée mais produit inattendu : crédits bloqués, à vérifier à la main", { orderId: order.id, saleId: sale.id, expected: order.product_id, got: sale.productIds });
      return "wrong_product";
    }
    await env.DB.prepare(
      `UPDATE credit_orders SET status = 'paid', amount = COALESCE(?, amount), currency = COALESCE(?, currency), updated_at = datetime('now')
       WHERE id = ? AND status = 'pending'`
    )
      .bind(sale.amount.value, sale.amount.currency, order.id)
      .run();
    return deliverCredits(env, order.id);
  }
  if (DEAD.has(sale.status)) {
    await env.DB.prepare(`UPDATE credit_orders SET status = 'failed', updated_at = datetime('now') WHERE id = ? AND status = 'pending'`).bind(order.id).run();
    return "failed";
  }
  return "still_pending";
}

// Verse les crédits d'une commande payée (rejouable sans risque : issuer ignore une commande déjà créditée), puis passe
// la commande en « credited », lui donne un numéro de reçu et envoie le reçu. Une seule exécution gagne le passage.
export async function deliverCredits(env: Env, orderId: string): Promise<string> {
  const order = await env.DB.prepare(`SELECT * FROM credit_orders WHERE id = ?`).bind(orderId).first<CreditOrderRow>();
  if (!order || order.status !== "paid") return order?.status === "credited" ? "already_done" : "not_paid";

  const res = await env.ISSUER.fetch("https://issuer/internal/credits", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId: order.org_id, orderId: order.id, credits: order.credits }),
  });
  if (!res.ok) {
    log("error", "Crédits payés mais non versés (le cron réessaiera)", { orderId: order.id, status: res.status });
    return "credit_failed";
  }
  const credited = await res.json<{ credits: number; expiresAt: string | null }>();

  const won = await env.DB.prepare(
    `UPDATE credit_orders SET status = 'credited', credited_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND status = 'paid'`
  )
    .bind(order.id)
    .run();
  if (!won.meta.changes) return "already_done";

  // Numéro donné une seule fois par commande (pas de trou dans la numérotation si une commande repassait ici).
  let receiptNumber = order.receipt_number;
  if (!receiptNumber) {
    receiptNumber = await nextReceiptNumber(env);
    await env.DB.prepare(`UPDATE credit_orders SET receipt_number = ? WHERE id = ? AND receipt_number IS NULL`).bind(receiptNumber, order.id).run();
  }
  await sendCreditReceipt(env, { ...order, receipt_number: receiptNumber }, credited.credits, credited.expiresAt);
  log("info", "Crédits versés", { orderId: order.id, credits: order.credits });
  return "credited";
}

// Numéro de reçu continu par année : AOM-2027-00001. UPDATE … RETURNING garantit qu'aucun numéro n'est donné deux fois.
async function nextReceiptNumber(env: Env): Promise<string> {
  const year = new Date().getUTCFullYear();
  await env.DB.prepare(`INSERT OR IGNORE INTO receipt_counters (year, last) VALUES (?, 0)`).bind(year).run();
  const row = await env.DB.prepare(`UPDATE receipt_counters SET last = last + 1 WHERE year = ? RETURNING last`).bind(year).first<{ last: number }>();
  return `AOM-${year}-${String(row?.last ?? 0).padStart(5, "0")}`;
}

// Reçu par email (au nom de l'organisation). Un échec d'envoi est journalisé sans annuler les crédits déjà versés.
async function sendCreditReceipt(env: Env, order: CreditOrderRow, balance: number, expiresAt: string | null): Promise<void> {
  try {
    const org = await issuerOrg(env, order.user_id);
    const contactRes = await env.USER.fetch(`https://internal/internal/user-contact?userId=${order.user_id}`, {
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
    });
    if (!contactRes.ok) throw new Error(`user-contact : HTTP ${contactRes.status}`);
    const contact = await contactRes.json<{ email: string; firstName: string | null }>();
    const mail = await env.NOTIFICATION.fetch("https://internal/send-credit-receipt", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: contact.email,
        receiptNumber: order.receipt_number,
        paidAt: new Date().toISOString(),
        orgName: org?.name ?? "Organisation",
        orgAddress: [org?.address, org?.city].filter(Boolean).join(", ") || null,
        orgNif: org?.nif ?? null,
        orgEmail: org?.email ?? null,
        pack: order.pack,
        credits: order.credits,
        launch: order.launch === 1,
        amount: order.amount,
        regularAmount: PACKS[order.pack].price,
        balance,
        expiresAt,
      }),
    });
    if (!mail.ok) throw new Error(`send-credit-receipt : HTTP ${mail.status}`);
  } catch (err) {
    log("error", "Reçu des crédits non envoyé", { orderId: order.id, message: String(err) });
  }
}

// Cron toutes les 15 min : relit chez Chariow les commandes en attente et reverse les crédits des commandes payées
// mais pas encore créditées. Au-delà de 72 h sans paiement : échec.
export async function reconcileCredits(env: Env, getSale: (env: Env, id: string) => Promise<ChariowSale>): Promise<{ checked: number; credited: number }> {
  let credited = 0;
  const { results: paid } = await env.DB.prepare(`SELECT id FROM credit_orders WHERE status = 'paid' LIMIT 30`).all<{ id: string }>();
  for (const { id } of paid) {
    try {
      if ((await deliverCredits(env, id)) === "credited") credited++;
    } catch (err) {
      log("error", "Versement des crédits impossible", { orderId: id, message: String(err) });
    }
  }
  const { results } = await env.DB.prepare(
    `SELECT * FROM credit_orders WHERE status = 'pending' AND provider_ref IS NOT NULL AND provider_ref <> ''
       AND created_at < datetime('now', '-5 minutes') AND created_at > datetime('now', '-72 hours')
     ORDER BY created_at DESC LIMIT 30`
  ).all<CreditOrderRow>();
  for (const order of results) {
    try {
      if ((await applyCreditSale(env, order, await getSale(env, order.provider_ref as string))) === "credited") credited++;
    } catch (err) {
      log("error", "Rattrapage impossible pour cette commande", { orderId: order.id, message: String(err) });
    }
  }
  await env.DB.prepare(
    `UPDATE credit_orders SET status = 'failed', updated_at = datetime('now') WHERE status = 'pending' AND created_at < datetime('now', '-72 hours')`
  ).run();
  return { checked: paid.length + results.length, credited };
}

// Cron de 8 h : rappels avant l'expiration des crédits (30 puis 7 jours), en cloche, sur l'appareil et par email.
export async function sendCreditReminders(env: Env): Promise<number> {
  const res = await env.ISSUER.fetch("https://issuer/internal/credit-reminders", { method: "POST" });
  if (!res.ok) throw new Error(`issuer /internal/credit-reminders : HTTP ${res.status}`);
  const { reminders } = await res.json<{ reminders: { userId: string; credits: number; expiresAt: string; stage: "30" | "7" }[] }>();
  let sent = 0;
  for (const r of reminders) {
    const date = new Date(r.expiresAt.replace(" ", "T") + "Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    const plural = r.credits > 1 ? "s" : "";
    const notify = await env.NOTIFICATION.fetch("https://internal/notify-user", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: r.userId,
        title: `${r.credits} crédit${plural} expire${r.credits > 1 ? "nt" : ""} le ${date}`,
        body: `Utilise-${r.credits > 1 ? "les" : "le"} pour publier un appel d'offres, ou achète de nouveaux crédits : chaque achat prolonge tout ton solde d'un an.`,
        url: "/emetteur/credits",
        email: true,
      }),
    });
    if (notify.ok) sent++;
    else log("error", "Rappel d'expiration non envoyé", { userId: r.userId, status: notify.status });
  }
  return sent;
}
