import type { Env, Period, Plan, TransactionRow } from "./types";
import { activateSubscription, sendReceipt } from "./activate";
import { verifySignature } from "./hmac";
import { ChariowError, createCheckout, getSale, type ChariowSale } from "./chariow-client";
import { applyCreditSale, findCreditOrder } from "./credits";

// Paiement par Chariow (09/12/2026). Principe, en trois idées :
// 1. Le webhook (« Pulse ») ne sert que de SONNETTE : il nous dit « la vente sal_… a bougé ». On ne croit pas son
//    contenu : on relit la vente chez Chariow (getSale), qui est la seule source de vérité.
// 2. Le cron de rattrapage (reconcileChariow, toutes les 15 min) fait exactement la même relecture pour les paiements
//    restés « pending » : si un webhook se perd, le client est activé au plus tard 15 minutes après.
// 3. L'activation se fait une seule fois grâce à un UPDATE conditionnel (status <> 'success') : si le webhook et le
//    cron arrivent en même temps, un seul des deux « gagne » la ligne et prolonge l'abonnement.

const PAID = new Set(["completed", "settled"]);
const DEAD = new Set(["failed", "abandoned"]);

// Produit Chariow correspondant à un forfait et une durée (variables de wrangler.toml, identifiants publics des
// produits créés par Kevin dans son tableau de bord Chariow). Le PRIX est réglé dans Chariow, pas dans le code.
export function productFor(env: Env, plan: Plan, period: Period): string | null {
  const map: Record<Plan, Record<Period, string | undefined>> = {
    pro: { monthly: env.CHARIOW_PRODUCT_PRO_MONTHLY, annual: env.CHARIOW_PRODUCT_PRO_ANNUAL },
    entreprise: { monthly: env.CHARIOW_PRODUCT_ENTREPRISE_MONTHLY, annual: env.CHARIOW_PRODUCT_ENTREPRISE_ANNUAL },
  };
  const id = map[plan][period]?.trim();
  return id ? id : null;
}

function log(level: "info" | "warn" | "error", message: string, extra: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ level, worker: "payment", provider: "chariow", message, ...extra }));
}

// Applique l'état d'une vente Chariow à notre transaction. Renvoie ce qui s'est passé (pour les journaux).
export async function applySale(env: Env, transaction: TransactionRow, sale: ChariowSale): Promise<string> {
  if (PAID.has(sale.status)) {
    const expected = productFor(env, transaction.plan, transaction.period ?? "monthly");
    // Garde-fou : la vente doit porter sur le produit prévu pour ce forfait (si Chariow nous dit lequel).
    if (expected && sale.productIds.length > 0 && !sale.productIds.includes(expected)) {
      log("error", "Vente payée mais produit inattendu : activation bloquée, à vérifier à la main", {
        transactionId: transaction.id,
        saleId: sale.id,
        expected,
        got: sale.productIds,
      });
      return "wrong_product";
    }

    // Une seule requête peut faire passer la ligne en 'success' (D1 exécute chaque requête de façon atomique).
    const won = await env.DB.prepare(
      `UPDATE transactions SET status = 'success', amount = COALESCE(?, amount), currency = COALESCE(?, currency),
              updated_at = datetime('now')
       WHERE id = ? AND status <> 'success'`
    )
      .bind(sale.amount.value, sale.amount.currency, transaction.id)
      .run();
    if ((won.meta.changes ?? 0) === 0) return "already_done";

    const paid: TransactionRow = {
      ...transaction,
      status: "success",
      amount: sale.amount.value ?? transaction.amount,
      currency: sale.amount.currency ?? transaction.currency,
    };
    try {
      const periodEnd = await activateSubscription(env, paid);
      await sendReceipt(env, paid, periodEnd);
    } catch (err) {
      // Activation ratée (ex. worker user indisponible) : on remet la ligne en attente pour que le cron réessaie.
      await env.DB.prepare(`UPDATE transactions SET status = 'pending', updated_at = datetime('now') WHERE id = ?`)
        .bind(transaction.id)
        .run();
      throw err;
    }
    log("info", "Paiement confirmé, forfait activé", { transactionId: transaction.id, saleId: sale.id, plan: transaction.plan });
    return "activated";
  }

  if (DEAD.has(sale.status)) {
    await env.DB.prepare(`UPDATE transactions SET status = 'failed', updated_at = datetime('now') WHERE id = ? AND status = 'pending'`)
      .bind(transaction.id)
      .run();
    return "failed";
  }

  return "still_pending"; // initiated / awaiting_payment : le client n'a pas encore payé
}

interface PulsePayload {
  event?: string;
  sale?: { id?: string; custom_metadata?: Record<string, unknown> | null } | null;
}

// Réception d'un Pulse. Règle importante : Chariow DÉSACTIVE le Pulse après 5 échecs d'une même livraison. On
// répond donc 200 à tout ce qui est correctement signé, même en cas d'erreur chez nous (journalisée) : le cron de
// rattrapage reprendra le paiement. Seule une signature invalide reçoit 401 (ce n'est pas Chariow qui parle).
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

    // Retrouver notre transaction : par l'identifiant de vente gardé à la création, sinon par nos métadonnées.
    const metaId = payload.sale?.custom_metadata?.transaction_id;
    const transaction =
      (await env.DB.prepare(`SELECT * FROM transactions WHERE provider = 'chariow' AND provider_ref = ?`).bind(saleId).first<TransactionRow>()) ??
      (typeof metaId === "string"
        ? await env.DB.prepare(`SELECT * FROM transactions WHERE provider = 'chariow' AND id = ?`).bind(metaId).first<TransactionRow>()
        : null);
    if (!transaction) {
      // Pas un abonnement : peut-être un achat de crédits de l'Espace émetteur (credits.ts).
      const order = await findCreditOrder(env, saleId, payload.sale?.custom_metadata?.credit_order_id);
      if (order) {
        if (order.status === "credited") return Response.json({ ok: true });
        return Response.json({ ok: true, outcome: await applyCreditSale(env, order, await getSale(env, saleId)) });
      }
      // Vente faite hors d'AOMakity (autre produit de la boutique, test manuel…) : rien à faire.
      log("warn", "Pulse pour une vente inconnue", { saleId, event });
      return Response.json({ ok: true, ignored: true });
    }
    if (transaction.status === "success") return Response.json({ ok: true });

    const sale = await getSale(env, saleId);
    const outcome = await applySale(env, transaction, sale);
    return Response.json({ ok: true, outcome });
  } catch (err) {
    log("error", "Pulse reçu mais non traité (le cron de rattrapage reprendra)", { message: String(err) });
    return Response.json({ ok: true, deferred: true });
  }
}

// Cron toutes les 15 minutes : relit chez Chariow les paiements encore en attente (créés il y a plus de 5 minutes,
// pour laisser le webhook arriver d'abord), au plus 30 par passage. Au-delà de 72 h sans paiement : échec.
export async function reconcileChariow(env: Env): Promise<{ checked: number; activated: number; expired: number }> {
  const { results } = await env.DB.prepare(
    `SELECT * FROM transactions
     WHERE provider = 'chariow' AND status = 'pending' AND provider_ref IS NOT NULL AND provider_ref <> ''
       AND created_at < datetime('now', '-5 minutes') AND created_at > datetime('now', '-72 hours')
     ORDER BY created_at DESC LIMIT 30`
  ).all<TransactionRow>();

  let activated = 0;
  for (const transaction of results) {
    try {
      const outcome = await applySale(env, transaction, await getSale(env, transaction.provider_ref as string));
      if (outcome === "activated") {
        activated++;
        log("warn", "Paiement rattrapé par le cron (le webhook n'est pas arrivé ou a échoué)", { transactionId: transaction.id });
      }
    } catch (err) {
      log("error", "Rattrapage impossible pour cette transaction", { transactionId: transaction.id, message: String(err) });
    }
  }

  const expired = await env.DB.prepare(
    `UPDATE transactions SET status = 'failed', updated_at = datetime('now')
     WHERE provider = 'chariow' AND status = 'pending' AND created_at < datetime('now', '-72 hours')`
  ).run();

  return { checked: results.length, activated, expired: expired.meta.changes ?? 0 };
}

// Numéro exigé par Chariow : chiffres seulement + code pays. Pour l'instant seulement les mobiles guinéens
// (« +2246XXXXXXXX » du profil, ou « 6XXXXXXXX » saisi), car le paiement passe par Mobile Money en Guinée.
export function guineanMobile(input: string | null | undefined): string | null {
  if (!input) return null;
  const compact = input.replace(/[\s.\-()]/g, "");
  const m = /^(?:\+?224)?(6\d{8})$/.exec(compact);
  return m ? m[1]! : null;
}

function fail(status: number, code: string, message: string): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

// Création d'un paiement Chariow (appelée par initiate.ts une fois les contrôles communs passés).
export async function initiateChariow(
  env: Env,
  userId: string,
  companyId: string,
  plan: Plan,
  period: Period,
  phoneFromForm: string | undefined,
  customerIp: string | null
): Promise<Response> {
  const productId = productFor(env, plan, period);
  if (!productId || !env.CHARIOW_API_KEY) {
    log("error", "Chariow non configuré (produit ou clé API manquant)", { plan, period });
    return fail(503, "provider_not_configured", "Le paiement de ce forfait n'est pas encore ouvert. Réessaie plus tard.");
  }

  const contactRes = await env.USER.fetch(`https://internal/internal/user-contact?userId=${userId}`, {
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
  });
  if (!contactRes.ok) return fail(502, "provider_error", "Impossible de lire ton profil. Réessaie dans un instant.");
  const contact = await contactRes.json<{ email: string; fullFirstName: string | null; lastName: string | null; phone: string | null }>();

  const phone = guineanMobile(phoneFromForm) ?? guineanMobile(contact.phone);
  if (!phone) {
    return fail(400, "phone_required", "Indique ton numéro de mobile guinéen (9 chiffres, commence par 6) pour payer par Mobile Money.");
  }

  const transactionId = crypto.randomUUID();
  // Montant provisoire à 0 : le vrai montant (et sa devise) est celui de la vente Chariow, recopié à la confirmation.
  await env.DB.prepare(
    `INSERT INTO transactions (id, user_id, company_id, plan, period, amount, currency, status, provider)
     VALUES (?, ?, ?, ?, ?, 0, 'GNF', 'pending', 'chariow')`
  )
    .bind(transactionId, userId, companyId, plan, period)
    .run();

  try {
    const checkout = await createCheckout(env, {
      productId,
      email: contact.email,
      firstName: contact.fullFirstName || "Client",
      lastName: contact.lastName || "AOMakity",
      phoneNumber: phone,
      phoneCountry: "GN",
      redirectUrl: `${env.FRONTEND_URL}/paiement/retour?transactionId=${transactionId}`,
      metadata: { transaction_id: transactionId, plan, period },
      customerIp,
    });

    if (checkout.step === "already_purchased" || !checkout.checkoutUrl) {
      // Produit « déjà acheté » selon Chariow (produit configuré en achat unique) ou montant nul : ne doit pas
      // arriver avec des produits bien réglés. On n'active rien ici ; le cron tranchera si une vente existe.
      log("error", "Chariow n'a pas renvoyé de page de paiement", { transactionId, step: checkout.step });
      await env.DB.prepare(`UPDATE transactions SET status = 'failed', provider_ref = ?, updated_at = datetime('now') WHERE id = ?`)
        .bind(checkout.saleId || null, transactionId)
        .run();
      return fail(502, "provider_error", "Le paiement n'a pas pu être ouvert. Écris-nous si le problème continue.");
    }

    await env.DB.prepare(
      `UPDATE transactions SET provider_ref = ?, amount = COALESCE(?, amount), currency = COALESCE(?, currency), updated_at = datetime('now') WHERE id = ?`
    )
      .bind(checkout.saleId, checkout.amount.value, checkout.amount.currency, transactionId)
      .run();
    return Response.json({ ok: true, transactionId, paymentUrl: checkout.checkoutUrl });
  } catch (err) {
    await env.DB.prepare(`UPDATE transactions SET status = 'failed', updated_at = datetime('now') WHERE id = ?`).bind(transactionId).run();
    log("error", "Création du paiement Chariow refusée", { transactionId, message: String(err) });
    const message =
      err instanceof ChariowError && err.status >= 400 && err.status < 500 && err.providerMessage
        ? err.providerMessage
        : "Le service de paiement est momentanément indisponible. Réessaie dans quelques minutes.";
    return fail(502, "provider_error", message);
  }
}
