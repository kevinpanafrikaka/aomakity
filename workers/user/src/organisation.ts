import type { AuthedUser, Env, UpdateOrganisationRequest } from "./types";
import { CITIES, COMPANY_SIZES, ORG_TYPES, SECTORS } from "./profile-options";

interface OrganisationRow {
  id: string;
  name: string;
  org_type: string | null;
  sector: string | null;
  city_region: string | null;
  city: string | null;
  company_size: string | null;
  registration_number: string | null;
  website: string | null;
  billing_name: string | null;
  profile_completed_at: string | null;
}

function bad(message: string): Response {
  return Response.json({ ok: false, error: { code: "invalid_request", message } }, { status: 400 });
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim().replace(/\s+/g, " ");
  return t.length > 0 && t.length <= max ? t : null;
}

export async function getOrganisation(env: Env, auth: AuthedUser): Promise<Response> {
  const organisation = await env.DB.prepare(
    `SELECT id, name, org_type, sector, city_region, city, company_size, registration_number, website, billing_name,
       profile_completed_at FROM companies WHERE id = ?`
  )
    .bind(auth.companyId)
    .first<OrganisationRow>();
  if (!organisation) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Organisation introuvable" } }, { status: 404 });
  }
  return Response.json({ ok: true, organisation, complete: organisation.profile_completed_at !== null });
}

// Profil Organisation (docs/formulaire-profil.md) : rempli au moment de choisir le forfait Entreprise, donc par
// un compte encore Free — pas de contrôle de forfait ici. C'est payment qui refuse d'initier un abonnement
// Entreprise tant que ce profil n'est pas complet (voir internal.ts, /internal/organisation-complete).
// Le formulaire envoie tous les champs à chaque enregistrement.
export async function updateOrganisation(env: Env, auth: AuthedUser, body: UpdateOrganisationRequest): Promise<Response> {
  const name = text(body.name, 120);
  const billingName = text(body.billingName, 120);
  if (!name) return bad("Nom de l'organisation requis");
  if (!billingName) return bad("Nom de la personne à facturer requis");
  if (!body.orgType || !ORG_TYPES.includes(body.orgType)) return bad("Type d'organisation invalide");
  if (!body.sector || !SECTORS.includes(body.sector)) return bad("Secteur invalide");
  if (!body.companySize || !COMPANY_SIZES.includes(body.companySize)) return bad("Nombre d'employés invalide");
  if (typeof body.cityRegion !== "string" || !CITIES[body.cityRegion]?.includes(body.city ?? "")) {
    return bad("Ville invalide pour cette région");
  }

  let registration: string | null = null;
  if (body.registrationNumber) {
    registration = text(body.registrationNumber, 60);
    if (!registration) return bad("Numéro d'immatriculation invalide");
  }

  let website: string | null = null;
  if (body.website) {
    website = text(body.website, 200);
    if (!website) return bad("Site web invalide");
    try {
      const parsed = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return bad("Site web invalide");
      website = parsed.toString();
    } catch {
      return bad("Site web invalide");
    }
  }

  await env.DB.prepare(
    `UPDATE companies SET name = ?, org_type = ?, sector = ?, region = ?, city_region = ?, city = ?, company_size = ?,
       registration_number = ?, website = ?, billing_name = ?, profile_completed_at = datetime('now') WHERE id = ?`
  )
    .bind(name, body.orgType, body.sector, body.cityRegion, body.cityRegion, body.city, body.companySize, registration, website, billingName, auth.companyId)
    .run();

  return getOrganisation(env, auth);
}
