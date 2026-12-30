import type { AuthedUser, Env, UpdateOrganisationRequest } from "./types";
import { companyDomain, verificationOf } from "./company-verify";
import { CITIES, COMPANY_SIZES, LEGACY_COMPANY_SIZES, NATURES, ORG_TYPES, SECTORS } from "./profile-options";

interface OrganisationRow {
  id: string;
  name: string;
  nature: string | null; // entreprise | independant | ong | public | groupement (migration 090)
  org_type: string | null;
  sector: string | null; // secteur principal = premier de `sectors`
  sectors: string | null; // tableau JSON ordonné (3 au plus), migration 081
  city_region: string | null;
  city: string | null;
  company_size: string | null;
  founded_year: number | null; // migration 090
  social_links: string | null; // JSON {facebook, linkedin, x, instagram}, migration 090
  registration_number: string | null;
  nif: string | null;
  pro_email: string | null;
  website: string | null;
  billing_name: string | null;
  profile_completed_at: string | null;
  domain_verified_at: string | null; // migration 094 : entreprise vérifiée par son domaine
  domain_verified_email: string | null;
}

const COLUMNS = `id, name, nature, org_type, sector, sectors, city_region, city, company_size, founded_year, social_links, registration_number, nif, pro_email, website, billing_name, profile_completed_at, domain_verified_at, domain_verified_email`;

function bad(message: string): Response {
  return Response.json({ ok: false, error: { code: "invalid_request", message } }, { status: 400 });
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim().replace(/\s+/g, " ");
  return t.length > 0 && t.length <= max ? t : null;
}

// Forfait Entreprise (13/10/2026, décision de Kevin) : en plus du reste du formulaire, RCCM, NIF, email professionnel
// et site web (page Facebook ou LinkedIn acceptée) sont obligatoires. Le nom de l'entreprise au moment de l'inscription
// est un nom provisoire (nom Google ou préfixe d'email) : le formulaire doit avoir été enregistré au moins une fois.
export function missingForEntreprise(o: OrganisationRow | null): string[] {
  if (!o) return ["organisation"];
  const missing: string[] = [];
  if (!o.profile_completed_at) missing.push("name");
  if (needsLegalForm(o.nature) && !o.org_type) missing.push("orgType");
  if (!o.sector) missing.push("sector");
  if (!o.city_region || !o.city) missing.push("city");
  if (!o.company_size) missing.push("companySize");
  if (!o.billing_name) missing.push("billingName");
  if (!o.registration_number) missing.push("registrationNumber");
  if (!o.nif) missing.push("nif");
  if (!o.pro_email) missing.push("proEmail");
  if (!o.website) missing.push("website");
  return missing;
}

// La forme juridique OHADA ne concerne que les entreprises (nature inconnue = ancien compte : on la demande encore).
function needsLegalForm(nature: string | null): boolean {
  return nature === null || nature === "entreprise";
}

// Ce que chaque compte donne à l'inscription (26/12/2026, « un compte = une entreprise ») : nature, forme OHADA si
// c'est une entreprise, nom et siège. Utilisé par le formulaire d'inscription et par l'écran unique des anciens comptes.
export interface OrganisationBasics {
  name: string;
  nature: string;
  orgType: string | null;
  cityRegion: string;
  city: string;
}

export function parseBasics(body: unknown): OrganisationBasics | string {
  if (!body || typeof body !== "object") return "Décris ton organisation";
  const b = body as Record<string, unknown>;
  const nature = typeof b.nature === "string" && NATURES.includes(b.nature) ? b.nature : null;
  if (!nature) return "Choisis le type de ton organisation";
  let orgType: string | null = null;
  if (nature === "entreprise") {
    if (typeof b.orgType !== "string" || !ORG_TYPES.includes(b.orgType) || b.orgType === "association") return "Choisis la forme juridique de ton entreprise";
    orgType = b.orgType;
  }
  const name = text(b.name, 120);
  if (!name) return "Indique le nom de ton organisation";
  if (typeof b.cityRegion !== "string" || typeof b.city !== "string" || !CITIES[b.cityRegion]?.includes(b.city)) return "Choisis la région, puis la ville du siège";
  // Attestation obligatoire (26/12/2026, décision de Kevin) : la personne engage sa responsabilité.
  if (b.certified !== true) return "Coche la case pour certifier les informations de ton organisation";
  return { name, nature, orgType, cityRegion: b.cityRegion, city: b.city };
}

export function basicsStatement(env: Env, companyId: string, userId: string, o: OrganisationBasics): D1PreparedStatement {
  return env.DB.prepare(
    // Nom verrouillé une fois l'entreprise vérifiée (30/12/2026).
    `UPDATE companies SET name = CASE WHEN domain_verified_at IS NULL THEN ? ELSE name END, nature = ?, org_type = ?, region = ?, city_region = ?, city = ?,
       certified_at = datetime('now'), certified_by = ?,
       profile_completed_at = COALESCE(profile_completed_at, datetime('now')) WHERE id = ?`
  ).bind(o.name, o.nature, o.orgType, o.cityRegion, o.cityRegion, o.city, userId, companyId);
}

// Écran unique des comptes créés avant le 26/12/2026 : seulement l'organisation (le reste du profil existe déjà).
export async function saveBasics(env: Env, auth: AuthedUser, body: unknown): Promise<Response> {
  const basics = parseBasics(body);
  if (typeof basics === "string") return bad(basics);
  await basicsStatement(env, auth.companyId, auth.userId, basics).run();
  return getOrganisation(env, auth);
}

// Secteurs d'une organisation en tableau : `sectors` (JSON) si présent, sinon l'ancien secteur unique.
export function sectorsOf(o: { sector: string | null; sectors: string | null }): string[] {
  try {
    const parsed = o.sectors ? (JSON.parse(o.sectors) as unknown) : null;
    if (Array.isArray(parsed)) return parsed.filter((v): v is string => typeof v === "string" && SECTORS.includes(v));
  } catch {
    // JSON illisible : on retombe sur le secteur principal
  }
  return o.sector ? [o.sector] : [];
}

export async function readOrganisation(env: Env, companyId: string): Promise<OrganisationRow | null> {
  return env.DB.prepare(`SELECT ${COLUMNS} FROM companies WHERE id = ?`).bind(companyId).first<OrganisationRow>();
}

export async function getOrganisation(env: Env, auth: AuthedUser): Promise<Response> {
  const organisation = await readOrganisation(env, auth.companyId);
  if (!organisation) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Organisation introuvable" } }, { status: 404 });
  }
  const { domain_verified_at: _verifiedAt, domain_verified_email: _verifiedEmail, ...visible } = organisation;
  return Response.json({
    ok: true,
    organisation: { ...visible, sectors: sectorsOf(organisation), social_links: socialOf(organisation.social_links) },
    verification: verificationOf(organisation),
    complete: organisation.profile_completed_at !== null,
    entrepriseReady: missingForEntreprise(organisation).length === 0,
  });
}

// RCCM guinéens réels (annuaire Telemo) : GN.TCC.2025.B.04396, GC-KAL/010.642B/2006, GN.KAL.2018.A.086 681… — formats
// trop variés pour un modèle strict : on écarte seulement ce qui ne peut pas être un numéro (trop court, sans chiffre).
function normalizeRccm(value: unknown): string | null | "invalid" {
  if (value === undefined || value === null || value === "") return null;
  const t = text(value, 40)?.toUpperCase() ?? null;
  if (!t || t.length < 6 || !/\d/.test(t) || !/^[A-Z0-9 ./\-]+$/.test(t)) return "invalid";
  return t;
}

// NIF : 9 chiffres pour 94 % des entreprises Telemo, mais les entreprises étrangères ont d'autres formats
// (FR81999147747, 91110000100001…) : 7 à 20 lettres ou chiffres, espaces retirés.
function normalizeNif(value: unknown): string | null | "invalid" {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return "invalid";
  const t = value.replace(/[\s.\-]/g, "").toUpperCase();
  return /^[A-Z0-9]{7,20}$/.test(t) ? t : "invalid";
}

// Email professionnel : n'importe quelle adresse utilisée pour l'activité (Gmail/Yahoo acceptés, décision de Kevin).
function normalizeEmail(value: unknown): string | null | "invalid" {
  if (value === undefined || value === null || value === "") return null;
  const t = text(value, 200)?.toLowerCase() ?? null;
  return t && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(t) ? t : "invalid";
}

function normalizeWebsite(value: unknown): string | null | "invalid" {
  if (value === undefined || value === null || value === "") return null;
  const t = text(value, 200);
  if (!t) return "invalid";
  try {
    const parsed = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || !parsed.hostname.includes(".")) return "invalid";
    return parsed.toString();
  } catch {
    return "invalid";
  }
}

// Réseaux sociaux (26/12/2026) : une adresse par réseau, vérifiée sur le nom de domaine du réseau.
const SOCIAL_HOSTS: Record<string, string[]> = {
  facebook: ["facebook.com", "fb.com"],
  linkedin: ["linkedin.com"],
  x: ["x.com", "twitter.com"],
  instagram: ["instagram.com"],
};
type SocialLinks = Record<string, string>;

function socialOf(raw: string | null): SocialLinks {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as SocialLinks) : {};
  } catch {
    return {};
  }
}

function normalizeSocial(value: unknown): SocialLinks | "invalid" {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "invalid";
  const out: SocialLinks = {};
  for (const [network, raw] of Object.entries(value as Record<string, unknown>)) {
    const hosts = SOCIAL_HOSTS[network];
    if (!hosts) return "invalid";
    if (raw === null || raw === undefined || raw === "") continue;
    const url = normalizeWebsite(raw);
    if (!url || url === "invalid") return "invalid";
    const host = new URL(url).hostname.replace(/^(www|m|web|mobile)\./, "");
    if (!hosts.some((h) => host === h || host.endsWith(`.${h}`))) return "invalid";
    out[network] = url;
  }
  return out;
}

// Année de création : entre 1900 et l'année en cours.
function normalizeYear(value: unknown): number | null | "invalid" {
  if (value === undefined || value === null || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isInteger(n) && n >= 1900 && n <= new Date().getUTCFullYear() ? n : "invalid";
}

// Profil Organisation, ouvert à tous les forfaits (13/10/2026). Toujours obligatoires : nom et statut. Le reste
// est facultatif, sauf pour le forfait Entreprise (forfait actuel, ou demandé au moment de payer : forEntreprise).
// C'est payment qui refuse d'initier un abonnement Entreprise tant que ces champs manquent (/internal/organisation-complete).
export async function updateOrganisation(env: Env, auth: AuthedUser, body: UpdateOrganisationRequest): Promise<Response> {
  const forEntreprise = body.forEntreprise === true || auth.plan === "entreprise";

  const name = text(body.name, 120);
  if (!name) return bad("Nom de l'organisation requis");
  // Nature : envoyée par le formulaire, sinon celle déjà enregistrée (anciens clients).
  let nature: string | null;
  if (body.nature !== undefined) {
    if (typeof body.nature !== "string" || !NATURES.includes(body.nature)) return bad("Type d'organisation invalide");
    nature = body.nature;
  } else {
    nature = (await readOrganisation(env, auth.companyId))?.nature ?? null;
  }
  let orgType: string | null = null;
  if (needsLegalForm(nature)) {
    if (!body.orgType || !ORG_TYPES.includes(body.orgType)) return bad("Statut (forme juridique) invalide");
    orgType = body.orgType;
  }

  // Plusieurs secteurs (sans limite : les doublons sont écartés, donc 13 au plus ; le premier est le principal) ; l'ancien champ `sector` seul reste accepté.
  const rawSectors: unknown = body.sectors !== undefined ? body.sectors : body.sector ? [body.sector] : [];
  if (!Array.isArray(rawSectors) || !rawSectors.every((v) => typeof v === "string" && SECTORS.includes(v))) return bad("Secteur invalide");
  const sectors = [...new Set(rawSectors as string[])];
  const sector = sectors[0] ?? null;
  const companySize = body.companySize
    ? COMPANY_SIZES.includes(body.companySize) || LEGACY_COMPANY_SIZES.includes(body.companySize)
      ? body.companySize
      : undefined
    : null;
  if (companySize === undefined) return bad("Nombre d'employés invalide");

  // Champs ajoutés le 26/12/2026 : absents d'une requête (ancien formulaire) = valeur déjà enregistrée gardée.
  const existing = body.foundedYear === undefined || body.socialLinks === undefined ? await readOrganisation(env, auth.companyId) : null;
  let foundedYear: number | null = existing?.founded_year ?? null;
  if (body.foundedYear !== undefined) {
    const y = normalizeYear(body.foundedYear);
    if (y === "invalid") return bad(`Année de création invalide (entre 1900 et ${new Date().getUTCFullYear()})`);
    foundedYear = y;
  }
  let socialJson: string | null = existing?.social_links ?? null;
  if (body.socialLinks !== undefined) {
    const links = body.socialLinks === null ? {} : normalizeSocial(body.socialLinks);
    if (links === "invalid") return bad("Lien de réseau social invalide (il doit mener au bon réseau)");
    socialJson = Object.keys(links).length > 0 ? JSON.stringify(links) : null;
  }

  let cityRegion: string | null = null;
  let city: string | null = null;
  if (body.cityRegion || body.city) {
    if (typeof body.cityRegion !== "string" || !CITIES[body.cityRegion]?.includes(body.city ?? "")) return bad("Ville invalide pour cette région");
    cityRegion = body.cityRegion;
    city = body.city ?? null;
  }

  const rccm = normalizeRccm(body.registrationNumber);
  if (rccm === "invalid") return bad("Numéro RCCM invalide");
  const nif = normalizeNif(body.nif);
  if (nif === "invalid") return bad("NIF invalide (7 à 20 lettres ou chiffres)");
  const proEmail = normalizeEmail(body.proEmail);
  if (proEmail === "invalid") return bad("Email professionnel invalide");
  const website = normalizeWebsite(body.website);
  if (website === "invalid") return bad("Site web invalide");
  const billingName = body.billingName ? text(body.billingName, 120) : null;

  // Entreprise vérifiée (30/12/2026, décision de Kevin) : le badge reste tant que le domaine du site est le même
  // (www, https ou page différente ne comptent pas) et le nom est alors verrouillé ; changer de domaine efface le badge.
  const current = await readOrganisation(env, auth.companyId);
  const host = companyDomain(website);
  const sameSite = website === (current?.website ?? null) || (host !== null && host === companyDomain(current?.website ?? null));
  if (current?.domain_verified_at && sameSite && name !== current.name.trim()) {
    return Response.json({ ok: false, error: { code: "name_locked", message: "Le nom d'une entreprise vérifiée ne se change pas ici. Écris à contact@aomakity.com." } }, { status: 409 });
  }
  const keep = sameSite ? 1 : 0;

  if (forEntreprise) {
    if (!sector) return bad("Au moins un secteur est requis pour le forfait Nimba");
    if (!city) return bad("Ville du siège requise pour le forfait Entreprise");
    if (!companySize) return bad("Nombre d'employés requis pour le forfait Nimba");
    if (!billingName) return bad("Nom de la personne à facturer requis pour le forfait Nimba");
    if (!rccm) return bad("Numéro RCCM requis pour le forfait Nimba");
    if (!nif) return bad("NIF requis pour le forfait Nimba");
    if (!proEmail) return bad("Email professionnel requis pour le forfait Nimba");
    if (!website) return bad("Site web, page Facebook ou LinkedIn requis pour le forfait Nimba");
  }

  await env.DB.prepare(
    `UPDATE companies SET name = ?, nature = ?, org_type = ?, sector = ?, sectors = ?, region = ?, city_region = ?, city = ?, company_size = ?, founded_year = ?, social_links = ?,
       registration_number = ?, nif = ?, pro_email = ?, website = ?, billing_name = ?, profile_completed_at = datetime('now'),
       domain_verified_at = CASE WHEN ? = 1 THEN domain_verified_at ELSE NULL END,
       domain_verified_email = CASE WHEN ? = 1 THEN domain_verified_email ELSE NULL END,
       verify_code_hash = CASE WHEN ? = 1 THEN verify_code_hash ELSE NULL END
     WHERE id = ?`
  )
    .bind(name, nature, orgType, sector, sectors.length > 0 ? JSON.stringify(sectors) : null, cityRegion, cityRegion, city, companySize, foundedYear, socialJson, rccm, nif, proEmail, website, billingName, keep, keep, keep, auth.companyId)
    .run();

  return getOrganisation(env, auth);
}
