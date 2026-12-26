// Worker issuer (24/12/2026) : Espace émetteur, étape 1 « Publier un AO ». Joignable seulement par api-gateway :
//   /issuer/organisation          GET (la mienne), POST (demande d'ouverture), PUT (modifier)
//   /issuer/tenders               GET (mes AO), POST (nouveau brouillon)
//   /issuer/tenders/:id           GET, PUT (modifier), DELETE (brouillon seulement)
//   /issuer/tenders/:id/document  GET, PUT (PDF brut), DELETE
//   /issuer/tenders/:id/publish | /close | /cancel   POST
//   /issuer/tenders/:id/quote     GET ?deadlineAt= (crédits nécessaires pour publier ou reporter)
//   /issuer/credits               GET (solde, date d'expiration, mouvements)
//   /issuer/lists                 GET (régions, secteurs, types : mêmes listes que le fil)
//   /internal/org, /internal/credits, /internal/credit-reminders : réservées au worker payment (Service Binding).
//     Ce worker n'a pas d'adresse publique et api-gateway ne transmet que /api/issuer/* et /api/admin/issuer/* :
//     ces routes ne sont donc pas joignables depuis Internet.
//   /admin/issuer/orgs            GET (?status=pending…)          — requireAdmin côté api-gateway
//   /admin/issuer/orgs/:id/review POST {decision, note, buyerSlug}  — requireAdmin côté api-gateway
//   /admin/issuer/orgs/:id/document GET (document de vérification, privé) — requireAdmin côté api-gateway
//   /issuer/organisation/verify/email | /code | /document  POST (vérification, voir verification.ts)
import { whoami } from "./auth";
import { fail, ok } from "./http";
import { ORG_KINDS, PROCUREMENT_TYPES, REGIONS, SECTORS } from "./lists";
import { creditOrg, expireAll, getCredits, remindersDue } from "./credits";
import { adminListOrgs, adminReviewOrg, createOrg, getMyOrg, orgOf, updateOrg } from "./orgs";
import {
  createTender,
  deleteDocument,
  deleteDraft,
  endTender,
  getDocument,
  getMyTender,
  listMyTenders,
  publishTender,
  putDocument,
  quoteTender,
  updateTender,
} from "./tenders";
import type { Env } from "./types";
import { adminDocument, confirmEmailCode, sendEmailCode, submitDocument } from "./verification";

const ID = /^[0-9a-f]{16}$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const method = request.method;

    // Administration : la vérification d'administrateur est faite par api-gateway (ce worker n'a pas d'adresse publique).
    if (parts[0] === "admin" && parts[1] === "issuer" && parts[2] === "orgs") {
      if (method === "GET" && parts.length === 3) return adminListOrgs(env, url);
      if (method === "POST" && parts.length === 5 && parts[4] === "review" && parts[3]) return adminReviewOrg(request, env, parts[3]);
      if (method === "GET" && parts.length === 5 && parts[4] === "document" && parts[3]) return adminDocument(env, parts[3]);
      return fail(404, "not_found", "Route inconnue");
    }

    if (parts[0] === "internal") return internal(request, env, url, parts);

    if (parts[0] !== "issuer") return fail(404, "not_found", "Route inconnue");
    if (method === "GET" && parts[1] === "lists" && parts.length === 2) {
      return ok({ regions: REGIONS, sectors: SECTORS, procurementTypes: PROCUREMENT_TYPES, orgKinds: ORG_KINDS });
    }

    const viewer = await whoami(request, env);
    if (!viewer) return fail(401, "unauthorized", "Connecte-toi pour accéder à l'espace émetteur.");

    if (parts[1] === "organisation" && parts.length === 2) {
      if (method === "GET") return getMyOrg(env, viewer);
      if (method === "POST") return createOrg(request, env, viewer);
      if (method === "PUT") return updateOrg(request, env, viewer);
    }

    // Vérification de l'organisation (26/12/2026) : code à l'email professionnel, ou documents.
    if (parts[1] === "organisation" && parts[2] === "verify" && parts.length === 4 && method === "POST") {
      if (parts[3] === "email") return sendEmailCode(request, env, viewer);
      if (parts[3] === "code") return confirmEmailCode(request, env, viewer);
      if (parts[3] === "document") return submitDocument(request, env, viewer);
    }

    if (parts[1] === "credits" && parts.length === 2 && method === "GET") {
      const org = await orgOf(env, viewer.userId);
      if (!org) return fail(404, "no_organisation", "Ce compte n'est rattaché à aucune organisation émettrice.");
      return getCredits(env, org);
    }

    if (parts[1] === "tenders") {
      if (parts.length === 2) {
        if (method === "GET") return listMyTenders(env, viewer);
        if (method === "POST") return createTender(request, env, viewer);
      }
      const id = parts[2];
      if (!id || !ID.test(id)) return fail(404, "not_found", "Appel d'offres introuvable.");
      if (parts.length === 3) {
        if (method === "GET") return getMyTender(env, viewer, id);
        if (method === "PUT") return updateTender(request, env, viewer, id);
        if (method === "DELETE") return deleteDraft(env, viewer, id);
      }
      if (parts.length === 4) {
        if (parts[3] === "document") {
          if (method === "GET") return getDocument(env, viewer, id);
          if (method === "PUT") return putDocument(request, env, viewer, id);
          if (method === "DELETE") return deleteDocument(env, viewer, id);
        }
        if (method === "GET" && parts[3] === "quote") return quoteTender(env, viewer, id, url);
        if (method === "POST" && parts[3] === "publish") return publishTender(env, viewer, id);
        if (method === "POST" && parts[3] === "close") return endTender(env, viewer, id, "closed");
        if (method === "POST" && parts[3] === "cancel") return endTender(env, viewer, id, "cancelled");
      }
    }
    return fail(404, "not_found", "Route inconnue");
  },

  // Chaque jour : remet à zéro les soldes de crédits expirés (journalisé). Les rappels avant expiration sont envoyés par
  // le worker payment (il lit /internal/credit-reminders), qui a le secret du worker notification.
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    const expired = await expireAll(env);
    if (expired) console.log(JSON.stringify({ level: "info", worker: "issuer", message: `Soldes de crédits expirés : ${expired}` }));
  },
};

// Routes internes appelées par le worker payment.
async function internal(request: Request, env: Env, url: URL, parts: string[]): Promise<Response> {
  if (request.method === "GET" && parts[1] === "org" && parts.length === 2) {
    const userId = url.searchParams.get("userId");
    if (!userId) return fail(400, "bad_request", "userId requis");
    const org = await orgOf(env, userId);
    if (!org) return fail(404, "no_organisation", "Aucune organisation émettrice.");
    return ok({
      organisation: { id: org.id, name: org.name, kind: org.kind, status: org.status, email: org.email, address: org.address, nif: org.nif, city: org.city, phone: org.phone },
    });
  }
  if (request.method === "POST" && parts[1] === "credits" && parts.length === 2) {
    const body = await request.json<{ orgId?: string; orderId?: string; credits?: number }>().catch(() => null);
    if (!body?.orgId || !body.orderId || !Number.isInteger(body.credits) || (body.credits as number) <= 0 || (body.credits as number) > 100) {
      return fail(400, "bad_request", "orgId, orderId et credits (entier de 1 à 100) requis");
    }
    const outcome = await creditOrg(env, body.orgId, body.orderId, body.credits as number);
    if (outcome === "no_org") return fail(404, "no_organisation", "Organisation introuvable.");
    const org = await env.DB.prepare(`SELECT credits, credits_expire_at FROM issuer_orgs WHERE id = ?`).bind(body.orgId).first<{ credits: number; credits_expire_at: string }>();
    return ok({ outcome, credits: org?.credits ?? 0, expiresAt: org?.credits_expire_at ?? null });
  }
  if (request.method === "POST" && parts[1] === "credit-reminders" && parts.length === 2) {
    return ok({ reminders: await remindersDue(env) });
  }
  return fail(404, "not_found", "Route inconnue");
}
