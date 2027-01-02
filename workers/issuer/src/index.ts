// Worker issuer (24/12/2026) : Espace émetteur, étape 1 « Publier un AO ». Joignable seulement par api-gateway :
//   /issuer/organisation          GET (créée et tenue à jour depuis « Mon entreprise », voir orgs.ts)
//   /issuer/tenders               GET (mes AO), POST (nouveau brouillon)
//   /issuer/tenders/:id           GET, PUT (modifier), DELETE (brouillon seulement)
//   /issuer/tenders/:id/document  GET, PUT (PDF brut), DELETE
//   /issuer/tenders/:id/image     GET, PUT (JPG, PNG ou WebP, 16:9), DELETE
//   /issuer/tenders/:id/publish | /close | /cancel   POST
//   /issuer/tenders/:id/quote     GET ?deadlineAt= (AOM nécessaires pour publier ou reporter)
//   /issuer/tenders/:id/applications                    GET (émetteur : nombre seul avant la date limite, dossiers après)
//   /issuer/tenders/:id/applications/:appId/docs/:n     GET (pièce d'un dossier, refusée avant la date limite)
//   /issuer/apply                        GET (candidat : mes dossiers encore ouverts)
//   /issuer/apply/:feedId                GET (candidat : l'AO, ses pièces demandées, mon dossier)
//   /issuer/apply/:feedId/docs/:n        GET, PUT (PDF brut), DELETE
//   /issuer/apply/:feedId/submit | /withdraw   POST
//   /issuer/lists                 GET (régions, secteurs, types : mêmes listes que le fil)
//   /admin/issuer/orgs            GET (?status=pending…)          — requireAdmin côté api-gateway
//   /admin/issuer/orgs/:id/review POST {decision, note, buyerSlug}  — requireAdmin côté api-gateway
import {
  deletePiece,
  getApplicationPiece,
  getMyApplication,
  getMyPiece,
  listApplications,
  notifyOpenings,
  putPiece,
  submitApplication,
  withdrawApplication,
  listMyApplications,
} from "./applications";
import { whoami } from "./auth";
import { fail, ok } from "./http";
import { ORG_KINDS, PROCUREMENT_TYPES, REGIONS, SECTORS } from "./lists";
import { adminListOrgs, adminReviewOrg, getMyOrg, syncVerified } from "./orgs";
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
import { isTester } from "./testers";
import type { Env } from "./types";

const ID = /^[0-9a-f]{16}$/;
const INDEX = /^\d{1,2}$/;

// Pendant l'essai, le bouton « Publier » ne s'ouvre que pour les comptes de test (testers.ts).
async function testerRequest(request: Request, env: Env): Promise<boolean> {
  const viewer = await whoami(request, env);
  return !!viewer && isTester(env.TENDERS_DB, viewer.userId);
}

export default {
  // Toutes les 15 minutes : prévient les émetteurs dont les dossiers viennent de s'ouvrir (date limite passée).
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(notifyOpenings(env));
  },

  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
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
      return ok({ regions: REGIONS, sectors: SECTORS, procurementTypes: PROCUREMENT_TYPES, orgKinds: ORG_KINDS, publishOpen: env.PUBLISH_OPEN === "1" || (await testerRequest(request, env)) });
    }

    const viewer = await whoami(request, env);
    if (!viewer) return fail(401, "unauthorized", "Connecte-toi pour accéder à l'espace émetteur.");
    // Pas pour un candidat (/apply) : il n'a pas besoin d'organisation émettrice.
    if (parts[1] !== "apply") await syncVerified(env, viewer);

    if (method === "GET" && parts[1] === "organisation" && parts.length === 2) return getMyOrg(env, viewer);

    // Candidat : dépôt d'un dossier sur un AO publié (identifiant de la carte du fil, src_aomakity_<16 hex>).
    if (method === "GET" && parts[1] === "apply" && parts.length === 2) return listMyApplications(env, viewer);
    if (parts[1] === "apply" && parts[2]) {
      const feedId = parts[2];
      if (parts.length === 3 && method === "GET") return getMyApplication(env, viewer, feedId);
      if (parts.length === 4 && method === "POST" && parts[3] === "submit") return submitApplication(env, viewer, feedId, ctx);
      if (parts.length === 4 && method === "POST" && parts[3] === "withdraw") return withdrawApplication(env, viewer, feedId);
      if (parts.length === 5 && parts[3] === "docs" && INDEX.test(parts[4]!)) {
        const index = Number(parts[4]);
        if (method === "GET") return getMyPiece(env, viewer, feedId, index);
        if (method === "PUT") return putPiece(request, env, viewer, feedId, index);
        if (method === "DELETE") return deletePiece(env, viewer, feedId, index);
      }
      return fail(404, "not_found", "Route inconnue");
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
        if (method === "GET" && parts[3] === "applications") return listApplications(env, viewer, id);
      }
      if (parts.length === 7 && method === "GET" && parts[3] === "applications" && ID.test(parts[4]!) && parts[5] === "docs" && INDEX.test(parts[6]!)) {
        return getApplicationPiece(env, viewer, id, parts[4]!, Number(parts[6]));
      }
    }
    return fail(404, "not_found", "Route inconnue");
  },
};
