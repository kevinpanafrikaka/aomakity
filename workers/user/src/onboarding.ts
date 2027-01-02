import type { AuthedUser, Env, ProfileFormRequest } from "./types";
import {
  JOB_ROLES,
  MARKET_TYPES,
  REFERRAL_SOURCES,
  REGIONS,
  SECTORS,
  USAGE_MODES,
} from "./profile-options";
import { getProfile } from "./profile";
import { normalizeWhatsapp } from "./phone";
import { basicsStatement, parseBasics } from "./organisation";
import { liveCompany } from "./team";


function bad(message: string): Response {
  return Response.json({ ok: false, error: { code: "invalid_request", message } }, { status: 400 });
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

function subset(values: unknown, allowed: string[]): string[] | null {
  if (!Array.isArray(values)) return null;
  const unique = [...new Set(values)];
  return unique.every((v): v is string => typeof v === "string" && allowed.includes(v)) ? unique : null;
}

// Formulaire d'inscription (26/12/2026, « un compte = une entreprise ») : l'organisation (nature, forme OHADA, nom,
// siège) et la personne, puis ce qu'elle cherche. Enregistré en une seule fois pour ne jamais laisser un profil à
// moitié rempli. Toute la validation se fait ici — le frontend n'est qu'une commodité.
export async function submitProfile(env: Env, auth: AuthedUser, body: ProfileFormRequest): Promise<Response> {
  const firstName = cleanText(body.firstName, 60);
  const lastName = cleanText(body.lastName, 60);
  if (!firstName || !lastName) return bad("Prénom et nom requis");

  if (!JOB_ROLES.includes(body.jobRole)) return bad("Fonction invalide");
  // Usage et origine : facultatifs depuis le 26/12/2026.
  const usageMode = body.usageMode ? body.usageMode : null;
  if (usageMode !== null && !USAGE_MODES.includes(usageMode)) return bad("Usage invalide");
  const referralSource = body.referralSource ? body.referralSource : null;
  if (referralSource !== null && !REFERRAL_SOURCES.includes(referralSource)) return bad("Origine invalide");

  // Organisation : envoyée par l'inscription ; absente quand « Mon profil » modifie seulement la personne.
  const organisation = body.organisation === undefined ? null : parseBasics(body.organisation);
  if (typeof organisation === "string") return bad(organisation);

  // Espace choisi (« Que veux-tu faire ? ») : absent = inchangé. Un émetteur ne renseigne pas ce qu'il cherche.
  if (body.space !== undefined && body.space !== "soumissionnaire" && body.space !== "emetteur") return bad("Espace invalide");
  const issuer = body.space === "emetteur";
  if (issuer && !organisation) return bad("Décris ton organisation");

  // « Le responsable du compte » (page Organisation, 02/01/2027) : seule la personne est envoyée. Ses choix de recherche et ses
  // alertes ne sont alors pas touchés, et un profil jamais terminé ne devient pas terminé.
  const personOnly = !organisation && body.sectors === undefined && body.regions === undefined && body.allRegions === undefined && body.marketTypes === undefined;
  const keepPrefs = issuer || personOnly;

  const sectors = keepPrefs ? [] : subset(body.sectors, SECTORS);
  if (!keepPrefs && (!sectors || sectors.length === 0)) return bad("Choisis au moins un secteur");

  const regions = keepPrefs ? [] : body.allRegions === true ? [...REGIONS] : subset(body.regions, REGIONS);
  if (!keepPrefs && (!regions || regions.length === 0)) return bad("Choisis au moins une région");

  const marketTypes = keepPrefs ? [] : subset(body.marketTypes, MARKET_TYPES);
  if (!keepPrefs && (!marketTypes || marketTypes.length === 0)) return bad("Choisis au moins un type de marché");

  let freeDescription: string | null = null;
  if (body.freeDescription !== undefined && body.freeDescription !== null && body.freeDescription !== "") {
    freeDescription = cleanText(body.freeDescription, 150);
    if (!freeDescription) return bad("La description est limitée à 150 caractères");
  }

  let whatsapp: string | null = null;
  if (body.whatsappNumber !== undefined && body.whatsappNumber !== null && body.whatsappNumber !== "") {
    whatsapp = normalizeWhatsapp(body.whatsappNumber);
    if (!whatsapp) return bad("Numéro WhatsApp invalide : en Guinée, un mobile compte 9 chiffres et commence par 6");
  }

  // Un membre d'une équipe (fonction masquée depuis le 25/12/2026) ne modifie pas l'entreprise de son administrateur.
  const live = await liveCompany(env, auth);
  const uid = auth.userId;
  await env.DB.batch([
    env.DB.prepare(
      // Champ absent de la requête = valeur gardée (l'inscription ne les envoie plus) ; présent et vide = effacé
      // (« Mon profil »).
      `UPDATE users SET first_name = ?, last_name = ?, full_name = ?, job_role = ?,
         usage_mode = CASE WHEN ? THEN ? ELSE usage_mode END,
         free_description = CASE WHEN ? THEN ? ELSE free_description END,
         whatsapp_number = CASE WHEN ? THEN ? ELSE whatsapp_number END,
         referral_source = CASE WHEN ? THEN ? ELSE referral_source END,
         space = CASE WHEN ? THEN ? ELSE space END,
         profile_completed_at = CASE WHEN ? THEN profile_completed_at ELSE datetime('now') END, updated_at = datetime('now') WHERE id = ?`
    ).bind(
      firstName, lastName, `${firstName} ${lastName}`, body.jobRole,
      body.usageMode !== undefined ? 1 : 0, usageMode,
      body.freeDescription !== undefined ? 1 : 0, freeDescription,
      body.whatsappNumber !== undefined ? 1 : 0, whatsapp,
      body.referralSource !== undefined ? 1 : 0, referralSource,
      body.space !== undefined ? 1 : 0, body.space ?? null,
      personOnly ? 1 : 0,
      uid
    ),
    ...(live.isMember || !organisation ? [] : [basicsStatement(env, live.auth.companyId, live.auth.userId, organisation)]),
    // Émetteur : ses choix de recherche ne sont pas touchés (il n'en donne pas).
    ...(keepPrefs ? [] : [
    env.DB.prepare(`DELETE FROM profile_sectors WHERE user_id = ?`).bind(uid),
    env.DB.prepare(`DELETE FROM profile_regions WHERE user_id = ?`).bind(uid),
    env.DB.prepare(`DELETE FROM user_market_types WHERE user_id = ?`).bind(uid),
    env.DB.prepare(`DELETE FROM alert_sectors WHERE user_id = ?`).bind(uid),
    env.DB.prepare(`DELETE FROM alert_regions WHERE user_id = ?`).bind(uid),
    ...(sectors ?? []).map((s) => env.DB.prepare(`INSERT INTO profile_sectors (user_id, sector) VALUES (?, ?)`).bind(uid, s)),
    ...(regions ?? []).map((r) => env.DB.prepare(`INSERT INTO profile_regions (user_id, region) VALUES (?, ?)`).bind(uid, r)),
    ...(marketTypes ?? []).map((t) => env.DB.prepare(`INSERT INTO user_market_types (user_id, market_type) VALUES (?, ?)`).bind(uid, t)),
    // Les alertes reprennent les choix du profil dans l'ordre choisi ; un compte Free n'envoie de toute façon
    // rien (filtré par forfait dans notification/match.ts) ; plus aucune limite de nombre depuis le 26/12/2026.
    ...(sectors ?? []).map((s) => env.DB.prepare(`INSERT INTO alert_sectors (user_id, sector) VALUES (?, ?)`).bind(uid, s)),
    ...(regions ?? []).map((r) => env.DB.prepare(`INSERT INTO alert_regions (user_id, region) VALUES (?, ?)`).bind(uid, r)),
    ]),
  ]);

  return getProfile(env, auth);
}
