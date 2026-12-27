import type { Env } from "./types";

export interface RouteMatch {
  service: Fetcher;
  path: string;
  requireAdmin: boolean;
}

// Table de routage — chemins publics réels (voir §7.5 du CDC, adapté aux routes
// effectivement construites plutôt qu'au tracé d'origine). Le webhook ChapChapPay n'est
// PAS routé ici : il tape directement l'URL publique de payment (déjà testé, pas de
// raison d'ajouter un saut de plus).
export function matchRoute(env: Env, pathname: string): RouteMatch | null {
  if (pathname === "/api/admin/health") return { service: env.MONITORING, path: "/health", requireAdmin: true };
  if (pathname === "/api/admin/events") return { service: env.MONITORING, path: "/events", requireAdmin: true };
  if (pathname === "/api/admin/stats") return { service: env.MONITORING, path: "/stats", requireAdmin: true };
  if (pathname === "/api/admin/sources") return { service: env.COLLECTOR, path: "/sources", requireAdmin: true };
  if (pathname === "/api/admin/overview") return { service: env.TENDERS, path: "/admin/overview", requireAdmin: true };
  if (pathname === "/api/admin/firms") return { service: env.TENDERS, path: "/admin/firms", requireAdmin: true };
  if (pathname === "/api/admin/awards") return { service: env.TENDERS, path: "/admin/awards", requireAdmin: true };
  if (pathname === "/api/admin/companies") return { service: env.TENDERS, path: "/admin/companies", requireAdmin: true };
  const adminCompany = /^\/api\/admin\/companies\/([a-z0-9-]{1,80})$/.exec(pathname);
  if (adminCompany) return { service: env.TENDERS, path: `/admin/companies/${adminCompany[1]}`, requireAdmin: true };
  if (pathname === "/api/admin/buyers") return { service: env.TENDERS, path: "/admin/buyers", requireAdmin: true };
  if (pathname === "/api/admin/reports") return { service: env.TENDERS, path: "/admin/reports", requireAdmin: true };
  if (pathname === "/api/admin/site-settings") return { service: env.USER, path: "/admin/site-settings", requireAdmin: true };
  if (pathname === "/api/admin/users") return { service: env.USER, path: "/admin/users", requireAdmin: true };
  if (pathname === "/api/admin/subscriptions") return { service: env.PAYMENT, path: "/admin/subscriptions", requireAdmin: true };
  if (pathname === "/api/admin/usage") return { service: env.AI_GATEWAY, path: "/admin/usage", requireAdmin: true };
  if (pathname === "/api/admin/promo") return { service: env.PAYMENT, path: "/admin/promo", requireAdmin: true };
  if (pathname === "/api/admin/claims") return { service: env.TENDERS, path: "/admin/claims", requireAdmin: true };
  const claimMatch = /^\/api\/admin\/claims\/([0-9a-f-]{36})\/(document|decision)$/.exec(pathname);
  if (claimMatch) return { service: env.TENDERS, path: `/admin/claims/${claimMatch[1]}/${claimMatch[2]}`, requireAdmin: true };

  // Espace émetteur (24/12/2026) : validation des organisations qui demandent à publier.
  if (pathname === "/api/admin/issuer/orgs") return { service: env.ISSUER, path: "/admin/issuer/orgs", requireAdmin: true };
  const issuerReview = /^\/api\/admin\/issuer\/orgs\/([0-9a-f-]{36})\/review$/.exec(pathname);
  if (issuerReview) return { service: env.ISSUER, path: `/admin/issuer/orgs/${issuerReview[1]}/review`, requireAdmin: true };

  const sourceMatch = /^\/api\/admin\/sources\/([^/]+)$/.exec(pathname);
  if (sourceMatch) return { service: env.COLLECTOR, path: `/sources/${sourceMatch[1]}`, requireAdmin: true };

  // Lien promotionnel (12/10/2026) : public (vérification du code avant inscription), redeem authentifié par
  // payment lui-même (cookie de session, pas requireAdmin — n'importe quel utilisateur connecté peut utiliser
  // SON propre code, comme pour /initiate).
  const promoMatch = /^\/api\/promo\/([A-Za-z0-9]{4,16})(\/redeem)?$/.exec(pathname);
  if (promoMatch) return { service: env.PAYMENT, path: `/promo/${promoMatch[1]}${promoMatch[2] ?? ""}`, requireAdmin: false };

  if (pathname.startsWith("/api/auth/")) {
    return { service: env.AUTH, path: pathname.slice("/api/auth".length), requireAdmin: false };
  }

  if (pathname === "/api/inbox" || pathname === "/api/inbox/read" || pathname === "/api/inbox/read-all") return { service: env.USER, path: pathname.slice("/api".length), requireAdmin: false };
  if (pathname === "/api/push/key" || pathname === "/api/push/subscribe" || pathname === "/api/push/unsubscribe") return { service: env.USER, path: pathname.slice("/api".length), requireAdmin: false };
  if (pathname === "/api/site-settings") return { service: env.USER, path: "/site-settings", requireAdmin: false };
  if (pathname === "/api/users/me") return { service: env.USER, path: "/users/me", requireAdmin: false };
  if (pathname === "/api/users/me/avatar") return { service: env.USER, path: "/users/me/avatar", requireAdmin: false };
  if (pathname === "/api/company/logo") return { service: env.USER, path: "/company/logo", requireAdmin: false };
  if (pathname === "/api/company/cover") return { service: env.USER, path: "/company/cover", requireAdmin: false };
  if (pathname.startsWith("/api/media/")) return { service: env.USER, path: pathname.slice("/api".length), requireAdmin: false };
  if (pathname === "/api/users/me/profile") return { service: env.USER, path: "/users/me/profile", requireAdmin: false };
  if (pathname === "/api/team" || pathname.startsWith("/api/team/")) return { service: env.USER, path: pathname.slice("/api".length), requireAdmin: false };
  if (pathname === "/api/organisation") return { service: env.USER, path: "/organisation", requireAdmin: false };
  if (pathname === "/api/organisation/basics") return { service: env.USER, path: "/organisation/basics", requireAdmin: false };
  if (pathname === "/api/organisation/verify/send") return { service: env.USER, path: "/organisation/verify/send", requireAdmin: false };
  if (pathname === "/api/organisation/verify/confirm") return { service: env.USER, path: "/organisation/verify/confirm", requireAdmin: false };
  if (pathname === "/api/company") return { service: env.USER, path: "/company", requireAdmin: false };
  if (pathname === "/api/alerts/test") return { service: env.USER, path: "/alerts/test", requireAdmin: false };
  if (pathname === "/api/alerts") return { service: env.USER, path: "/alerts", requireAdmin: false };

  // Espace émetteur : le worker issuer vérifie lui-même la session (via user) et les droits sur chaque AO.
  if (pathname === "/api/issuer" || pathname.startsWith("/api/issuer/")) {
    return { service: env.ISSUER, path: pathname.slice("/api".length), requireAdmin: false };
  }

  if (pathname === "/api/tenders" || pathname.startsWith("/api/tenders/")) {
    return { service: env.TENDERS, path: pathname.slice("/api".length), requireAdmin: false };
  }

  // Lien « Me désabonner » des emails : public, le jeton signé du lien fait office d'authentification (voir notification/src/unsubscribe.ts).
  if (pathname === "/api/notifications/unsubscribe") return { service: env.NOTIFICATION, path: "/unsubscribe", requireAdmin: false };

  if (pathname === "/api/payment/initiate") return { service: env.PAYMENT, path: "/initiate", requireAdmin: false };
  if (pathname === "/api/payment/transactions") return { service: env.PAYMENT, path: "/transactions", requireAdmin: false };
  if (pathname === "/api/payment/cancel") return { service: env.PAYMENT, path: "/cancel", requireAdmin: false };
  if (pathname === "/api/payment/resume") return { service: env.PAYMENT, path: "/resume", requireAdmin: false };
  if (pathname === "/api/payment/subscription") return { service: env.PAYMENT, path: "/subscription", requireAdmin: false };
  if (pathname === "/api/payment/status") return { service: env.PAYMENT, path: "/status", requireAdmin: false };
  if (pathname === "/api/payment/launch-trial") return { service: env.PAYMENT, path: "/launch-trial", requireAdmin: false };
  if (pathname === "/api/payment/launch-trial/activate") return { service: env.PAYMENT, path: "/launch-trial/activate", requireAdmin: false };
  // Crédits de l'Espace émetteur (25/12/2026) : packs (public), achat, état d'une commande, historique des reçus.
  if (pathname === "/api/payment/credits/packs") return { service: env.PAYMENT, path: "/credits/packs", requireAdmin: false };
  if (pathname === "/api/payment/credits/initiate") return { service: env.PAYMENT, path: "/credits/initiate", requireAdmin: false };
  if (pathname === "/api/payment/credits/order") return { service: env.PAYMENT, path: "/credits/order", requireAdmin: false };
  if (pathname === "/api/payment/credits/orders") return { service: env.PAYMENT, path: "/credits/orders", requireAdmin: false };

  // Webhook Chariow (25/12/2026) : le Pulse appelle https://api.aomakity.com/webhooks/chariow, transmis tel quel à
  // payment (corps brut et en-tête x-chariow-signature intacts : proxyRequest ne relit pas le corps). La signature est
  // vérifiée par payment. Appel serveur à serveur sans en-tête Origin, donc non bloqué par isForbiddenOrigin.
  if (pathname === "/webhooks/chariow") return { service: env.PAYMENT, path: "/webhooks/chariow", requireAdmin: false };
  // Webhook ChapChapPay (25/12/2026) : même principe, payment n'a plus d'adresse workers.dev publique.
  if (pathname === "/webhooks/chapchappay") return { service: env.PAYMENT, path: "/webhooks/chapchappay", requireAdmin: false };
  // Relais DGCMP du téléphone de Kevin (25/12/2026) : routes de l'extractor, protégées par son secret RELAY_SECRET.
  if (pathname === "/relay/dgcmp" || pathname === "/relay/dgcmp-backfill-list" || pathname === "/relay/dgcmp-backfill") {
    return { service: env.EXTRACTOR, path: `/_${pathname.slice(1)}`, requireAdmin: false };
  }

  return null;
}
