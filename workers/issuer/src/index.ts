// Worker issuer (24/12/2026) : Espace émetteur, étape 1 « Publier un AO ». Joignable seulement par api-gateway :
//   /issuer/organisation          GET (la mienne), POST (demande d'ouverture), PUT (modifier)
//   /issuer/tenders               GET (mes AO), POST (nouveau brouillon)
//   /issuer/tenders/:id           GET, PUT (modifier), DELETE (brouillon seulement)
//   /issuer/tenders/:id/document  GET, PUT (PDF brut), DELETE
//   /issuer/tenders/:id/image     GET, PUT (JPG, PNG ou WebP, 16:9), DELETE
//   /issuer/tenders/:id/publish | /close | /cancel   POST
//   /issuer/tenders/:id/quote     GET ?deadlineAt= (AOM nécessaires pour publier ou reporter)
//   /issuer/lists                 GET (régions, secteurs, types : mêmes listes que le fil)
//   /admin/issuer/orgs            GET (?status=pending…)          — requireAdmin côté api-gateway
//   /admin/issuer/orgs/:id/review POST {decision, note, buyerSlug}  — requireAdmin côté api-gateway
import { whoami } from "./auth";
import { fail, ok } from "./http";
import { ORG_KINDS, PROCUREMENT_TYPES, REGIONS, SECTORS } from "./lists";
import { adminListOrgs, adminReviewOrg, createOrg, getMyOrg, syncVerified, updateOrg } from "./orgs";
import {
  createTender,
  deleteDocument,
  deleteDraft,
  deleteImage,
  endTender,
  getDocument,
  getImage,
  getMyTender,
  listMyTenders,
  publishTender,
  putDocument,
  putImage,
  quoteTender,
  updateTender,
} from "./tenders";
import type { Env } from "./types";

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
      return fail(404, "not_found", "Route inconnue");
    }

    if (parts[0] !== "issuer") return fail(404, "not_found", "Route inconnue");
    if (method === "GET" && parts[1] === "lists" && parts.length === 2) {
      return ok({ regions: REGIONS, sectors: SECTORS, procurementTypes: PROCUREMENT_TYPES, orgKinds: ORG_KINDS, publishOpen: env.PUBLISH_OPEN === "1" });
    }

    const viewer = await whoami(request, env);
    if (!viewer) return fail(401, "unauthorized", "Connecte-toi pour accéder à l'espace émetteur.");
    await syncVerified(env, viewer);

    if (parts[1] === "organisation" && parts.length === 2) {
      if (method === "GET") return getMyOrg(env, viewer);
      if (method === "POST") return createOrg(request, env, viewer);
      if (method === "PUT") return updateOrg(request, env, viewer);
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
        if (parts[3] === "image") {
          if (method === "GET") return getImage(env, viewer, id);
          if (method === "PUT") return putImage(request, env, viewer, id);
          if (method === "DELETE") return deleteImage(env, viewer, id);
        }
        if (method === "GET" && parts[3] === "quote") return quoteTender(env, viewer, id, url);
        if (method === "POST" && parts[3] === "publish") return publishTender(env, viewer, id);
        if (method === "POST" && parts[3] === "close") return endTender(env, viewer, id, "closed");
        if (method === "POST" && parts[3] === "cancel") return endTender(env, viewer, id, "cancelled");
      }
    }
    return fail(404, "not_found", "Route inconnue");
  },
};
