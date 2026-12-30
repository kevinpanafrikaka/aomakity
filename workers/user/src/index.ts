import { confirmCompanyCode, isCompanyVerified, sendCompanyCode } from "./company-verify";
import type { Env, ProfileFormRequest, SetPlanRequest, UpdateAlertsRequest, UpdateCompanyRequest, UpdateOrganisationRequest, UpdateProfileRequest } from "./types";
import { getSiteSettings, updateSiteSettings } from "./site-settings";
import { authenticate } from "./auth-middleware";
import { getProfile, updateProfile } from "./profile";
import { getCompany, updateCompany } from "./company";
import { getAlerts, updateAlerts } from "./alerts";
import { submitProfile } from "./onboarding";
import { getOrganisation, saveBasics, sectorsOf, updateOrganisation } from "./organisation";
import { setPlan, isEmailVerified, isOrganisationComplete, companyStatus, getUserContact, listAdminUsers } from "./internal";
import { parseJsonBody } from "./parse-json";
import { listInbox, markAllRead, markRead } from "./notifications";
import { pushKey, subscribePush, unsubscribePush } from "./push";
import { deleteImage, serveMedia, uploadImage } from "./media";
import { acceptInvitation, declineInvitation, getTeam, inviteMember, leaveTeam, liveCompany, previewInvitation, removeTeamMember, revokeInvite } from "./team";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Route interne (Service Binding depuis payment) — authentifiée par secret partagé,
    // pas par le JWT utilisateur, donc traitée avant le middleware d'auth ci-dessous.
    if (request.method === "POST" && url.pathname === "/internal/set-plan") {
      if (request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) {
        return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
      }
      const parsed = await parseJsonBody<SetPlanRequest>(request);
      if (!parsed.ok) return parsed.response;
      return setPlan(env, parsed.data);
    }

    if (request.method === "GET" && url.pathname === "/internal/email-verified") {
      if (request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) {
        return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
      }
      const userId = url.searchParams.get("userId");
      if (!userId) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "userId requis" } }, { status: 400 });
      }
      return isEmailVerified(env, userId);
    }

    if (request.method === "GET" && url.pathname === "/internal/user-contact") {
      if (request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) {
        return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
      }
      const userId = url.searchParams.get("userId");
      if (!userId) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "userId requis" } }, { status: 400 });
      }
      return getUserContact(env, userId);
    }

    if (request.method === "GET" && url.pathname === "/internal/company-status") {
      if (request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) {
        return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
      }
      const userId = url.searchParams.get("userId");
      if (!userId) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "userId requis" } }, { status: 400 });
      }
      return companyStatus(env, userId);
    }

    if (request.method === "GET" && url.pathname === "/internal/organisation-complete") {
      if (request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) {
        return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
      }
      const userId = url.searchParams.get("userId");
      if (!userId) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "userId requis" } }, { status: 400 });
      }
      return isOrganisationComplete(env, userId);
    }

    // Onglet admin « Utilisateurs » — api-gateway a déjà vérifié l'admin en amont (voir admin-guard.ts), comme
    // pour /sources de collector : pas de contrôle supplémentaire ici.
    if (request.method === "GET" && url.pathname === "/admin/users") {
      return listAdminUsers(env);
    }

    // Réglages du site public (pied de page) : lecture publique, écriture par l'admin (vérifié par api-gateway).
    if (request.method === "GET" && url.pathname === "/site-settings") return getSiteSettings(env);
    if (request.method === "PUT" && url.pathname === "/admin/site-settings") return updateSiteSettings(request, env);

    // Lecture publique des images de profil (adresses non devinables, voir media.ts).
    if (request.method === "GET" && url.pathname.startsWith("/media/")) {
      return serveMedia(env, decodeURIComponent(url.pathname.slice("/media/".length)));
    }

    // Aperçu d'une invitation d'équipe (page du lien, avant la connexion) : le jeton du lien fait office de preuve.
    if (request.method === "GET" && url.pathname === "/team/invitation") {
      return previewInvitation(env, url.searchParams.get("token") ?? "");
    }

    const sessionAuth = await authenticate(request, env);

    if (!sessionAuth) {
      return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
    }

    let auth = sessionAuth;

    // Entreprise : l'identifiant vient de la base et non du jeton de connexion (15 min), et un membre d'équipe ne la
    // modifie pas (seul l'admin le peut). Voir team.ts / liveCompany.
    if (url.pathname === "/organisation" || url.pathname === "/organisation/basics" || url.pathname.startsWith("/organisation/verify/") || url.pathname === "/company" || url.pathname === "/company/logo" || url.pathname === "/company/cover") {
      const live = await liveCompany(env, sessionAuth);
      auth = live.auth;
      if (request.method !== "GET" && live.isMember) {
        return Response.json(
          { ok: false, error: { code: "team_member", message: "Seul l'administrateur de l'équipe peut modifier l'entreprise." } },
          { status: 403 }
        );
      }
    }

    if (request.method === "GET" && url.pathname === "/push/key") return pushKey(env);
    if (request.method === "POST" && url.pathname === "/push/subscribe") {
      const parsed = await parseJsonBody<{ endpoint?: string; keys?: { p256dh?: string; auth?: string } }>(request);
      if (!parsed.ok) return parsed.response;
      return subscribePush(env, auth, parsed.data, request.headers.get("User-Agent"));
    }
    if (request.method === "POST" && url.pathname === "/push/unsubscribe") {
      const parsed = await parseJsonBody<{ endpoint?: string }>(request);
      if (!parsed.ok) return parsed.response;
      return unsubscribePush(env, auth, parsed.data);
    }
    if (request.method === "GET" && url.pathname === "/inbox") return listInbox(env, auth);
    if (request.method === "POST" && url.pathname === "/inbox/read") {
      const parsed = await parseJsonBody<{ type?: string; id?: string }>(request);
      if (!parsed.ok) return parsed.response;
      return markRead(env, auth, parsed.data);
    }
    if (request.method === "POST" && url.pathname === "/inbox/read-all") return markAllRead(env, auth);

    // Appelé par api-gateway via Service Binding (pas par le navigateur) pour vérifier qui est admin, en relayant
    // le cookie de session tel quel — remplace le secret partagé unique (10/10/2026, voir admin-guard.ts côté
    // api-gateway). Après `authenticate(request, env)` ci-dessus, donc déjà protégé par une session valide.
    if (request.method === "GET" && url.pathname === "/internal/admin-check") {
      return Response.json({ ok: true, isAdmin: auth.isAdmin });
    }
    // Identité de la session pour le worker issuer (24/12/2026), qui n'a pas JWT_SECRET : ne renvoie que les informations
    // de la personne qui présente ce cookie, donc rien qu'elle ne sache déjà.
    if (request.method === "GET" && url.pathname === "/internal/whoami") {
      // companyVerified (27/12/2026) : l'entreprise a confirmé une adresse sur le domaine de son site ; le worker issuer
      // en déduit qu'une organisation émettrice est vérifiée (plus d'examen manuel).
      const live = await liveCompany(env, sessionAuth);
      // plan et nom de l'entreprise (28/12/2026) : lus en base et non dans le jeton (15 min), pour le dépôt des candidatures
      // (il faut un forfait payant en cours) et l'en-tête du dossier vu par l'émetteur après la date limite.
      const row = await env.DB.prepare(`SELECT u.plan, c.name AS company_name, c.nature, c.org_type, c.sector, c.sectors, c.city, c.city_region, c.founded_year, c.company_size, c.website, c.pro_email, c.logo_key
         FROM users u LEFT JOIN companies c ON c.id = u.company_id WHERE u.id = ?`)
        .bind(auth.userId)
        .first<{ plan: string; company_name: string | null; sector: string | null; sectors: string | null } & Record<string, string | number | null>>();
      return Response.json({
        ok: true,
        userId: auth.userId,
        isAdmin: auth.isAdmin,
        companyVerified: await isCompanyVerified(env, live.auth.companyId),
        companyId: live.auth.companyId,
        companyName: row?.company_name ?? null,
        // Fiche jointe au dossier de candidature (30/12/2026). Ni RCCM ni NIF : ils ne sortent pas de « Mon entreprise ».
        companyCard: row?.company_name
          ? {
              nature: row.nature,
              orgType: row.org_type,
              sectors: sectorsOf(row),
              city: row.city,
              cityRegion: row.city_region,
              foundedYear: row.founded_year,
              companySize: row.company_size,
              website: row.website,
              email: row.pro_email,
              logoKey: row.logo_key,
            }
          : null,
        plan: row?.plan ?? "free",
      });
    }

    if (request.method === "GET" && url.pathname === "/users/me") return getProfile(env, (await liveCompany(env, auth)).auth);
    if (request.method === "PUT" && url.pathname === "/users/me") {
      const parsed = await parseJsonBody<UpdateProfileRequest>(request);
      if (!parsed.ok) return parsed.response;
      return updateProfile(env, auth, parsed.data);
    }

    if (request.method === "PUT" && url.pathname === "/users/me/profile") {
      const parsed = await parseJsonBody<ProfileFormRequest>(request);
      if (!parsed.ok) return parsed.response;
      return submitProfile(env, auth, parsed.data);
    }

    if (url.pathname === "/users/me/avatar") {
      if (request.method === "POST") return uploadImage(request, env, auth, "avatar");
      if (request.method === "DELETE") return deleteImage(env, auth, "avatar");
    }
    if (url.pathname === "/company/logo") {
      if (request.method === "POST") return uploadImage(request, env, auth, "logo");
      if (request.method === "DELETE") return deleteImage(env, auth, "logo");
    }
    if (url.pathname === "/company/cover") {
      if (request.method === "POST") return uploadImage(request, env, auth, "cover");
      if (request.method === "DELETE") return deleteImage(env, auth, "cover");
    }

    if (request.method === "GET" && url.pathname === "/organisation") return getOrganisation(env, auth);
    if (request.method === "PUT" && url.pathname === "/organisation/basics") {
      // Écran unique des comptes créés avant le 26/12/2026 (organisation pas encore décrite).
      const parsed = await parseJsonBody<unknown>(request);
      if (!parsed.ok) return parsed.response;
      return saveBasics(env, auth, parsed.data);
    }
    if (request.method === "POST" && url.pathname === "/organisation/verify/send") {
      const parsed = await parseJsonBody<{ email?: unknown }>(request);
      if (!parsed.ok) return parsed.response;
      return sendCompanyCode(env, auth, parsed.data);
    }
    if (request.method === "POST" && url.pathname === "/organisation/verify/confirm") {
      const parsed = await parseJsonBody<{ code?: unknown }>(request);
      if (!parsed.ok) return parsed.response;
      return confirmCompanyCode(env, auth, parsed.data);
    }
    if (request.method === "PUT" && url.pathname === "/organisation") {
      const parsed = await parseJsonBody<UpdateOrganisationRequest>(request);
      if (!parsed.ok) return parsed.response;
      return updateOrganisation(env, auth, parsed.data);
    }

    if (request.method === "GET" && url.pathname === "/company") return getCompany(env, auth);
    if (request.method === "PUT" && url.pathname === "/company") {
      const parsed = await parseJsonBody<UpdateCompanyRequest>(request);
      if (!parsed.ok) return parsed.response;
      return updateCompany(env, auth, parsed.data);
    }

    if (request.method === "GET" && url.pathname === "/team") return getTeam(env, auth);
    if (request.method === "POST" && url.pathname === "/team/invite") {
      const parsed = await parseJsonBody<{ email?: string }>(request);
      if (!parsed.ok) return parsed.response;
      return inviteMember(env, auth, parsed.data);
    }
    if (request.method === "POST" && url.pathname === "/team/invite/revoke") {
      const parsed = await parseJsonBody<{ id?: string }>(request);
      if (!parsed.ok) return parsed.response;
      return revokeInvite(env, auth, parsed.data);
    }
    if (request.method === "POST" && url.pathname === "/team/remove") {
      const parsed = await parseJsonBody<{ userId?: string }>(request);
      if (!parsed.ok) return parsed.response;
      return removeTeamMember(env, auth, parsed.data);
    }
    if (request.method === "POST" && url.pathname === "/team/leave") return leaveTeam(env, auth);
    if (request.method === "POST" && url.pathname === "/team/accept") {
      const parsed = await parseJsonBody<{ token?: string; inviteId?: string }>(request);
      if (!parsed.ok) return parsed.response;
      return acceptInvitation(env, auth, parsed.data);
    }
    if (request.method === "POST" && url.pathname === "/team/decline") {
      const parsed = await parseJsonBody<{ inviteId?: string }>(request);
      if (!parsed.ok) return parsed.response;
      return declineInvitation(env, auth, parsed.data);
    }

    if (request.method === "POST" && url.pathname === "/alerts/test") {
      if (auth.plan === "free") {
        return Response.json({ ok: false, error: { code: "plan_required", message: "Les alertes sont réservées à Pro et Entreprise" } }, { status: 403 });
      }
      const response = await env.NOTIFICATION.fetch("https://notification/send-test", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
        body: JSON.stringify({ userId: auth.userId }),
      });
      return new Response(response.body, { status: response.status, headers: { "Content-Type": "application/json" } });
    }
    if (request.method === "GET" && url.pathname === "/alerts") return getAlerts(env, auth);
    if (request.method === "PUT" && url.pathname === "/alerts") {
      const parsed = await parseJsonBody<UpdateAlertsRequest>(request);
      if (!parsed.ok) return parsed.response;
      return updateAlerts(env, auth, parsed.data);
    }

    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },
};
