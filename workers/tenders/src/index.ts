import type { Env } from "./types";
import { authenticate } from "./auth-middleware";
import { lookupCompanies } from "./company-lookup";
import { parseJsonBody } from "./parse-json";
import { decideClaim, getClaimDocument, getMyPage, listClaims, startEmailClaim, submitDocumentClaim, verifyEmailClaim } from "./page-claims";
import { listTenders } from "./list";
import { getTenderDetail } from "./detail";
import { getTenderImage, getTenderImagesPdf, getTenderPdf } from "./pdf";
import { toggleFavorite, listFavorites } from "./favorites";
import { exportTenders } from "./export";
import { listSectors, listRegions, listProcurementTypes } from "./taxonomy";
import { countMatching } from "./count";
import { getWeather } from "./weather";
import { getSourceProfile, listSourceProfiles, toggleFollow, listFollowedSlugs, markSourceSeen, listMyFollows, setFollowNotify } from "./sources";
import { getSimilar } from "./similar";
import { recordEvent } from "./stats";
import { listAwards, listPlanned, listProjects, getProjectTransactions } from "./insights";
import { recordPlannedEvent, togglePlannedSave } from "./planned-stats";
import { recordProjectEvent, toggleProjectSave } from "./project-stats";
import { getBuyerProfile, listBuyerProfiles, listFollowedBuyerSlugs, reportBuyer, toggleBuyerFollow } from "./buyers";
import { collectedPublic } from "./types";
import { getFirmProfile, listCompanies, listFirmProfiles, reportCompany } from "./firms";
import { getAdminOverview, listAdminFirms, listAdminBuyers, listAdminReports } from "./admin";

function unauthorized(): Response {
  return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const segments = url.pathname.split("/").filter(Boolean); // ["tenders", ...]

    // Protégée en amont par api-gateway (requireAdmin, voir router.ts/admin-guard.ts) — aucune vérification
    // supplémentaire ici, comme les autres routes /admin/* déjà en place côté collector/monitoring.
    if (request.method === "GET" && segments.length === 2 && segments[0] === "admin" && segments[1] === "overview") {
      return getAdminOverview(env);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "admin" && segments[1] === "firms") {
      return listAdminFirms(env);
    }
    // Données collectées masquées au public (24/12/2026) : lisibles ici seulement, à des fins commerciales.
    if (request.method === "GET" && segments.length === 2 && segments[0] === "admin" && segments[1] === "awards") {
      return listAwards(env, url, null, true);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "admin" && segments[1] === "companies") {
      return listCompanies(env, url, true);
    }
    if (request.method === "GET" && segments.length === 3 && segments[0] === "admin" && segments[1] === "companies") {
      return getFirmProfile(env, segments[2] as string, true);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "admin" && segments[1] === "buyers") {
      return listAdminBuyers(env);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "admin" && segments[1] === "reports") {
      return listAdminReports(env);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "admin" && segments[1] === "claims") {
      return listClaims(env, url);
    }
    if (request.method === "GET" && segments.length === 4 && segments[0] === "admin" && segments[1] === "claims" && segments[3] === "document") {
      return getClaimDocument(env, segments[2] as string);
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "admin" && segments[1] === "claims" && segments[3] === "decision") {
      const parsed = await parseJsonBody<{ approve?: boolean; note?: string }>(request);
      if (!parsed.ok) return parsed.response;
      return decideClaim(env, segments[2] as string, parsed.data);
    }

    if (request.method === "GET" && segments.length === 1 && segments[0] === "tenders") {
      return listTenders(env, url, await authenticate(request, env));
    }

    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "favorites") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return listFavorites(env, auth);
    }

    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "export") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return exportTenders(env, auth, url);
    }

    // Listes fixes pour peupler le formulaire de préférences — voir taxonomy.ts.
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "sectors") {
      return listSectors();
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "regions") {
      return listRegions();
    }
    // Météo de la carte d'accueil, pour un compte connecté.
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "weather") {
      if (!(await authenticate(request, env))) return unauthorized();
      return getWeather(url);
    }
    // Fiches des sources — avant la route de détail d'un AO (/tenders/:id), qui accepterait « sources » comme identifiant.
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "sources") {
      return listSourceProfiles(env, await authenticate(request, env));
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "follows") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return listMyFollows(env, auth);
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "tenders" && (segments[1] === "sources" || segments[1] === "buyers") && segments[3] === "notify") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      const body = (await request.json().catch(() => null)) as { enabled?: boolean } | null;
      if (typeof body?.enabled !== "boolean") return Response.json({ ok: false, error: { code: "bad_request", message: "enabled attendu" } }, { status: 400 });
      return setFollowNotify(env, auth, segments[1] === "sources" ? "source" : "buyer", segments[2] as string, body.enabled);
    }
    if (request.method === "GET" && segments.length === 3 && segments[0] === "tenders" && segments[1] === "sources" && segments[2] === "followed") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return listFollowedSlugs(env, auth);
    }
    if (request.method === "GET" && segments.length === 3 && segments[0] === "tenders" && segments[1] === "sources") {
      return getSourceProfile(env, segments[2] as string, await authenticate(request, env));
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "tenders" && segments[1] === "sources" && segments[3] === "seen") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return markSourceSeen(env, auth, segments[2] as string);
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "tenders" && segments[1] === "sources" && segments[3] === "follow") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return toggleFollow(env, auth, segments[2] as string);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "awards") {
      // AOM Awards vierge (24/12/2026) : tant que les attributions collectées sont masquées, la liste est vide pour
      // tout le monde, sans contrôle de forfait (sinon un compte Free verrait « réservé Entreprise » sur un espace vide).
      if (!collectedPublic(env)) return listAwards(env, url, null);
      // Réservé au forfait Entreprise (décision de Kevin, 30/09/2026) : concurrents et prix pratiqués.
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      if (auth.plan !== "entreprise") {
        return Response.json(
          { ok: false, error: { code: "plan_forbidden", message: "Les résultats sont réservés au forfait Entreprise" } },
          { status: 403 }
        );
      }
      return listAwards(env, url, auth);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "planned") {
      return listPlanned(env, url, await authenticate(request, env));
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "tenders" && segments[1] === "planned" && segments[3] === "event") {
      return recordPlannedEvent(env, request, await authenticate(request, env), segments[2] as string);
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "tenders" && segments[1] === "planned" && segments[3] === "save") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return togglePlannedSave(env, auth, segments[2] as string);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "projects") {
      return listProjects(env, url, await authenticate(request, env));
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "tenders" && segments[1] === "projects" && segments[3] === "event") {
      return recordProjectEvent(env, request, await authenticate(request, env), segments[2] as string);
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "tenders" && segments[1] === "projects" && segments[3] === "save") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return toggleProjectSave(env, auth, segments[2] as string);
    }
    if (request.method === "GET" && segments.length === 4 && segments[0] === "tenders" && segments[1] === "projects" && segments[3] === "transactions") {
      return getProjectTransactions(env, segments[2] as string);
    }
    // Fiches acheteurs — avant la route de détail d'un AO (/tenders/:id), qui accepterait « buyers » comme identifiant.
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "buyers") {
      return listBuyerProfiles(env, await authenticate(request, env));
    }
    if (request.method === "GET" && segments.length === 3 && segments[0] === "tenders" && segments[1] === "buyers" && segments[2] === "followed") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return listFollowedBuyerSlugs(env, auth);
    }
    if (request.method === "GET" && segments.length === 3 && segments[0] === "tenders" && segments[1] === "buyers") {
      return getBuyerProfile(env, segments[2] as string, await authenticate(request, env));
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "tenders" && segments[1] === "buyers" && segments[3] === "follow") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return toggleBuyerFollow(env, auth, segments[2] as string);
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "tenders" && segments[1] === "buyers" && segments[3] === "report") {
      return reportBuyer(env, request, await authenticate(request, env), segments[2] as string);
    }
    if (request.method === "POST" && segments.length === 4 && segments[0] === "tenders" && segments[1] === "companies" && segments[3] === "report") {
      return reportCompany(env, request, (await authenticate(request, env))?.userId ?? null, segments[2] as string);
    }
    // Réclamation / vérification d'une Page entreprise (13/10/2026) : comptes connectés seulement.
    if (segments[0] === "tenders" && segments[1] === "pages") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      if (request.method === "GET" && segments.length === 3 && segments[2] === "mine") return getMyPage(env, auth);
      if (request.method === "POST" && segments.length === 4 && segments[2] === "claim") {
        if (segments[3] === "document") return submitDocumentClaim(env, auth, request);
        const parsed = await parseJsonBody<Record<string, string>>(request);
        if (!parsed.ok) return parsed.response;
        if (segments[3] === "email") return startEmailClaim(env, auth, parsed.data);
        if (segments[3] === "code") return verifyEmailClaim(env, auth, parsed.data);
      }
    }
    // Rapprochement du formulaire entreprise avec l'annuaire Telemo : comptes connectés seulement.
    if (request.method === "GET" && segments.length === 3 && segments[0] === "tenders" && segments[1] === "companies" && segments[2] === "lookup") {
      if (!(await authenticate(request, env))) return unauthorized();
      return lookupCompanies(env, url);
    }
    // Fiches entreprises — avant la route de détail d'un AO (/tenders/:id), qui accepterait « firms » comme identifiant.
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "companies") {
      return listCompanies(env, url);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "firms") {
      return listFirmProfiles(env);
    }
    if (request.method === "GET" && segments.length === 3 && segments[0] === "tenders" && segments[1] === "firms") {
      return getFirmProfile(env, segments[2] as string);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "count") {
      return countMatching(env, url);
    }
    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders" && segments[1] === "procurement-types") {
      return listProcurementTypes();
    }

    if (request.method === "GET" && segments.length === 2 && segments[0] === "tenders") {
      return getTenderDetail(env, segments[1] as string, await authenticate(request, env));
    }

    if (request.method === "GET" && segments.length === 4 && segments[0] === "tenders" && segments[2] === "images") {
      return getTenderImage(env, segments[1] as string, segments[3] as string);
    }

    if (request.method === "GET" && segments.length === 3 && segments[0] === "tenders" && segments[2] === "images.pdf") {
      return getTenderImagesPdf(env, segments[1] as string);
    }

    if (request.method === "GET" && segments.length === 3 && segments[0] === "tenders" && segments[2] === "similar") {
      return getSimilar(env, segments[1] as string);
    }

    if (request.method === "GET" && segments.length === 3 && segments[0] === "tenders" && segments[2] === "pdf") {
      return getTenderPdf(env, segments[1] as string);
    }

    if (request.method === "POST" && segments.length === 3 && segments[0] === "tenders" && segments[2] === "event") {
      return recordEvent(env, request, await authenticate(request, env), segments[1] as string);
    }

    if (request.method === "POST" && segments.length === 3 && segments[0] === "tenders" && segments[2] === "save") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      return toggleFavorite(env, auth, segments[1] as string);
    }

    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },
};
