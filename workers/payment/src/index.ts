import { authenticate } from "./auth-middleware";
import { getWallet, internalAom } from "./aom";
import { claimGift, getGift } from "./aom-gift";
import { buyPack, getOrder, listOrders, listPacks, reconcileOrders } from "./aom-orders";
import { renewSubscriptions, sendRenewalNotices, setAutoRenew, subscribeWithAom, syncRecentPlans } from "./aom-plans";
import { handleChariowWebhook } from "./chariow";
import { handleWebhook } from "./webhook";
import { parseJsonBody } from "./parse-json";
import { cancelSubscription, expireSubscriptions, failStalePayments, getSubscription, listTransactions, resumeSubscription } from "./subscription";
import { listAdminSubscriptions } from "./admin";
import { checkPromoCode, createPromoCode, listPromoCodes, redeemPromoCode, type CreatePromoBody } from "./promo";
import { checkRateLimit, clientIp, tooManyRequests } from "./rate-limit";
import type { Env } from "./types";

function unauthorized(): Response {
  return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Worker issuer seulement (Service Binding) : débiter une publication d'AO.
    if (url.pathname.startsWith("/internal/aom/")) return internalAom(request, env, url);

    if (request.method === "POST" && url.pathname === "/webhooks/chapchappay") {
      return handleWebhook(env, request);
    }
    if (request.method === "POST" && url.pathname === "/webhooks/chariow") {
      return handleChariowWebhook(env, request);
    }

    // Onglet admin « Abonnements » — api-gateway a déjà vérifié l'admin en amont (voir admin-guard.ts), comme
    // pour /sources de collector : pas de contrôle supplémentaire ici.
    if (request.method === "GET" && url.pathname === "/admin/subscriptions") {
      return listAdminSubscriptions(env);
    }
    if (request.method === "GET" && url.pathname === "/admin/promo") {
      return listPromoCodes(env);
    }
    if (request.method === "POST" && url.pathname === "/admin/promo") {
      const parsed = await parseJsonBody<CreatePromoBody>(request);
      if (!parsed.ok) return parsed.response;
      return createPromoCode(env, parsed.data);
    }

    // Lien promotionnel (12/10/2026) : vérification publique, le consultant n'est pas encore connecté.
    // Insensible à la casse (le code s'écrit en majuscules, mais quelqu'un peut le taper/coller en minuscules) —
    // checkPromoCode/redeemPromoCode remettent en majuscules avant de chercher en base.
    const promoMatch = /^\/promo\/([A-Za-z0-9]{4,16})$/.exec(url.pathname);
    if (request.method === "GET" && promoMatch) {
      // 12 essais par minute et par adresse : assez pour une personne qui se trompe, trop peu pour deviner un code.
      if (!(await checkRateLimit(env, `promo-check:${clientIp(request)}`, 12, 60))) return tooManyRequests();
      return checkPromoCode(env, promoMatch[1]!);
    }
    const redeemMatch = /^\/promo\/([A-Za-z0-9]{4,16})\/redeem$/.exec(url.pathname);
    if (request.method === "POST" && redeemMatch) {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return redeemPromoCode(env, auth, redeemMatch[1]!);
    }

    // Points AOM (27/12/2026). La liste des packs est publique (page Tarifs).
    if (request.method === "GET" && url.pathname === "/aom/packs") return listPacks(env);
    if (url.pathname === "/aom" || url.pathname.startsWith("/aom/")) {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      const route = `${request.method} ${url.pathname}`;
      if (route === "GET /aom") return getWallet(env, auth);
      if (route === "GET /aom/gift") return getGift(env, auth);
      if (route === "POST /aom/gift") return claimGift(env, auth);
      if (route === "GET /aom/orders") return listOrders(env, auth);
      if (route === "GET /aom/order") return getOrder(env, auth, url.searchParams.get("id") ?? "");
      if (route === "POST /aom/buy" || route === "POST /aom/subscribe" || route === "POST /aom/auto-renew") {
        const parsed = await parseJsonBody<Record<string, unknown>>(request);
        if (!parsed.ok) return parsed.response;
        if (url.pathname === "/aom/subscribe") return subscribeWithAom(env, auth, parsed.data);
        if (url.pathname === "/aom/auto-renew") return setAutoRenew(env, auth, parsed.data);
        const ip = clientIp(request);
        return buyPack(env, auth, parsed.data, ip === "unknown" ? null : ip);
      }
    }

    if (request.method === "GET" && url.pathname === "/transactions") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return listTransactions(env, auth);
    }

    if (request.method === "POST" && (url.pathname === "/cancel" || url.pathname === "/resume")) {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return url.pathname === "/cancel" ? cancelSubscription(env, auth) : resumeSubscription(env, auth);
    }

    if (request.method === "GET" && url.pathname === "/subscription") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return getSubscription(env, auth);
    }

    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },

  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    const info = (message: string) => console.log(JSON.stringify({ level: "info", worker: "payment", message }));
    // Toutes les 15 minutes : achats d'AOM dont le webhook ne serait pas arrivé, et forfaits payés pas encore posés.
    if (controller.cron === "*/15 * * * *") {
      const r = await reconcileOrders(env);
      if (r.checked) info(`Rattrapage des achats d'AOM : ${r.checked} relus, ${r.credited} versés`);
      await syncRecentPlans(env);
      return;
    }
    if (controller.cron === "0 8 * * *") {
      const sent = await sendRenewalNotices(env);
      if (sent) info(`Rappels de renouvellement envoyés : ${sent}`);
      return;
    }
    // 3 h : renouveler d'abord depuis le solde, expirer ensuite ce qui n'a pas été renouvelé.
    const renewal = await renewSubscriptions(env);
    const expired = await expireSubscriptions(env);
    const stale = await failStalePayments(env);
    info(`Forfaits renouvelés : ${renewal.renewed}, solde insuffisant : ${renewal.short}, expirés : ${expired} ; paiements en attente clos : ${stale}`);
  },
};
