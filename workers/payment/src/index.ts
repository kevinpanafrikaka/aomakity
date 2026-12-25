import type { Env, InitiateRequest } from "./types";
import { authenticate } from "./auth-middleware";
import { initiate } from "./initiate";
import { getStatus } from "./status";
import { handleWebhook } from "./webhook";
import { handleChariowWebhook, reconcileChariow } from "./chariow";
import { parseJsonBody } from "./parse-json";
import { cancelSubscription, expireSubscriptions, failStalePayments, getSubscription, listTransactions, resumeSubscription } from "./subscription";
import { listAdminSubscriptions } from "./admin";
import { checkPromoCode, createPromoCode, listPromoCodes, redeemPromoCode, type CreatePromoBody } from "./promo";
import { checkRateLimit, clientIp, tooManyRequests } from "./rate-limit";
import { activateLaunchTrial, getLaunchTrial, sendTrialReminders } from "./launch-trial";
import { getCreditOrder, initiateCredits, listCreditOrders, listPacks, reconcileCredits, sendCreditReminders } from "./credits";
import { getSale } from "./chariow-client";

function unauthorized(): Response {
  return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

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

    if (request.method === "POST" && url.pathname === "/initiate") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      const parsed = await parseJsonBody<InitiateRequest>(request);
      if (!parsed.ok) return parsed.response;
      const ip = clientIp(request);
      return initiate(env, auth, parsed.data, ip === "unknown" ? null : ip);
    }

    if (request.method === "GET" && url.pathname === "/status") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      const transactionId = url.searchParams.get("transactionId");
      if (!transactionId) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "transactionId requis" } }, { status: 400 });
      }
      return getStatus(env, auth, transactionId);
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

    // Offre de lancement : mois Entreprise offert, sans code (launch-trial.ts).
    if (url.pathname === "/launch-trial" || url.pathname === "/launch-trial/activate") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      if (request.method === "GET" && url.pathname === "/launch-trial") return getLaunchTrial(env, auth);
      if (request.method === "POST" && url.pathname === "/launch-trial/activate") return activateLaunchTrial(env, auth);
    }

    // Crédits de l'Espace émetteur (25/12/2026, credits.ts). La liste des packs est publique (prix affichés).
    if (request.method === "GET" && url.pathname === "/credits/packs") return listPacks(env);
    if (url.pathname.startsWith("/credits/")) {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      if (request.method === "POST" && url.pathname === "/credits/initiate") {
        const parsed = await parseJsonBody<{ pack?: unknown; phone?: string }>(request);
        if (!parsed.ok) return parsed.response;
        const ip = clientIp(request);
        return initiateCredits(env, auth, parsed.data, ip === "unknown" ? null : ip);
      }
      if (request.method === "GET" && url.pathname === "/credits/order") {
        const id = url.searchParams.get("id");
        if (!id) return Response.json({ ok: false, error: { code: "bad_request", message: "id requis" } }, { status: 400 });
        return getCreditOrder(env, auth, id);
      }
      if (request.method === "GET" && url.pathname === "/credits/orders") return listCreditOrders(env, auth);
    }

    if (request.method === "GET" && url.pathname === "/subscription") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return getSubscription(env, auth);
    }

    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },

  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    // Toutes les 15 minutes : rattrapage des paiements Chariow dont le webhook ne serait pas arrivé.
    if (controller.cron === "*/15 * * * *") {
      const r = await reconcileChariow(env);
      if (r.checked || r.expired) console.log(JSON.stringify({ level: "info", worker: "payment", provider: "chariow", message: "Rattrapage", ...r }));
      const c = await reconcileCredits(env, getSale);
      if (c.checked) console.log(JSON.stringify({ level: "info", worker: "payment", provider: "chariow", message: "Rattrapage des crédits émetteur", ...c }));
      return;
    }
    if (controller.cron === "0 8 * * *") {
      const sent = await sendTrialReminders(env);
      if (sent) console.log(JSON.stringify({ level: "info", worker: "payment", message: `Rappels de fin d'essai envoyés : ${sent}` }));
      try {
        const credits = await sendCreditReminders(env);
        if (credits) console.log(JSON.stringify({ level: "info", worker: "payment", message: `Rappels d'expiration des crédits envoyés : ${credits}` }));
      } catch (err) {
        console.log(JSON.stringify({ level: "error", worker: "payment", message: `Rappels des crédits : ${String(err)}` }));
      }
      return;
    }
    const expired = await expireSubscriptions(env);
    const stale = await failStalePayments(env);
    console.log(JSON.stringify({ level: "info", worker: "payment", message: `Abonnements expirés : ${expired} ; paiements en attente clos : ${stale}` }));
  },
};
