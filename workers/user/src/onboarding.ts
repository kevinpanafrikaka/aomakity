import type { AuthedUser, Env, ProfileFormRequest } from "./types";
import {
  CITIES,
  EXPERIENCES,
  JOB_ROLES,
  MARKET_SIZES,
  MARKET_TYPES,
  REFERRAL_SOURCES,
  REGIONS,
  SECTORS,
  USAGE_MODES,
} from "./profile-options";
import { getProfile } from "./profile";

// Mêmes limites que alerts.ts pour Pro : le formulaire est rempli juste après l'inscription (forfait Free, donc
// sans limite), mais un utilisateur Pro qui le refait ne peut pas dépasser ce que son forfait active.
const PRO_MAX_SECTORS = 3;
const PRO_MAX_REGIONS = 2;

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

// Formulaire de profil en trois écrans (docs/formulaire-profil.md) : enregistré en une seule fois pour ne jamais
// laisser un profil à moitié rempli. Toute la validation se fait ici — le frontend n'est qu'une commodité.
export async function submitProfile(env: Env, auth: AuthedUser, body: ProfileFormRequest): Promise<Response> {
  const firstName = cleanText(body.firstName, 60);
  const lastName = cleanText(body.lastName, 60);
  if (!firstName || !lastName) return bad("Prénom et nom requis");

  if (!JOB_ROLES.includes(body.jobRole)) return bad("Fonction invalide");
  if (!USAGE_MODES.includes(body.usageMode)) return bad("Usage invalide");
  if (!MARKET_SIZES.includes(body.marketSize)) return bad("Taille de marché invalide");
  if (!EXPERIENCES.includes(body.experience)) return bad("Expérience invalide");
  if (!REFERRAL_SOURCES.includes(body.referralSource)) return bad("Origine invalide");

  const sectors = subset(body.sectors, SECTORS);
  if (!sectors || sectors.length === 0) return bad("Choisis au moins un secteur");

  const regions = body.allRegions === true ? [...REGIONS] : subset(body.regions, REGIONS);
  if (!regions || regions.length === 0) return bad("Choisis au moins une région");

  const marketTypes = subset(body.marketTypes, MARKET_TYPES);
  if (!marketTypes || marketTypes.length === 0) return bad("Choisis au moins un type de marché");

  if (typeof body.cityRegion !== "string" || !CITIES[body.cityRegion]?.includes(body.city)) {
    return bad("Ville invalide pour cette région");
  }

  let freeDescription: string | null = null;
  if (body.freeDescription !== undefined && body.freeDescription !== null && body.freeDescription !== "") {
    freeDescription = cleanText(body.freeDescription, 150);
    if (!freeDescription) return bad("La description est limitée à 150 caractères");
  }

  let whatsapp: string | null = null;
  if (body.whatsappNumber !== undefined && body.whatsappNumber !== null && body.whatsappNumber !== "") {
    const digits = String(body.whatsappNumber).replace(/[\s.-]/g, "");
    if (!/^\+?[0-9]{8,15}$/.test(digits)) return bad("Numéro de téléphone invalide");
    whatsapp = digits;
  }

  if (auth.plan === "pro" && (sectors.length > PRO_MAX_SECTORS || regions.length > PRO_MAX_REGIONS)) {
    return Response.json(
      {
        ok: false,
        error: {
          code: "plan_limit",
          message: `Le plan Pro autorise au maximum ${PRO_MAX_SECTORS} secteurs et ${PRO_MAX_REGIONS} régions`,
        },
      },
      { status: 403 }
    );
  }

  const uid = auth.userId;
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE users SET first_name = ?, last_name = ?, full_name = ?, job_role = ?, usage_mode = ?, market_size = ?,
         experience = ?, city_region = ?, city = ?, free_description = ?, whatsapp_number = COALESCE(?, whatsapp_number),
         referral_source = ?, profile_completed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`
    ).bind(
      firstName, lastName, `${firstName} ${lastName}`, body.jobRole, body.usageMode, body.marketSize, body.experience,
      body.cityRegion, body.city, freeDescription, whatsapp, body.referralSource, uid
    ),
    env.DB.prepare(`DELETE FROM profile_sectors WHERE user_id = ?`).bind(uid),
    env.DB.prepare(`DELETE FROM profile_regions WHERE user_id = ?`).bind(uid),
    env.DB.prepare(`DELETE FROM user_market_types WHERE user_id = ?`).bind(uid),
    env.DB.prepare(`DELETE FROM alert_sectors WHERE user_id = ?`).bind(uid),
    env.DB.prepare(`DELETE FROM alert_regions WHERE user_id = ?`).bind(uid),
    ...sectors.map((s) => env.DB.prepare(`INSERT INTO profile_sectors (user_id, sector) VALUES (?, ?)`).bind(uid, s)),
    ...regions.map((r) => env.DB.prepare(`INSERT INTO profile_regions (user_id, region) VALUES (?, ?)`).bind(uid, r)),
    ...marketTypes.map((t) => env.DB.prepare(`INSERT INTO user_market_types (user_id, market_type) VALUES (?, ?)`).bind(uid, t)),
    // Les alertes reprennent les choix du profil dans l'ordre choisi ; un compte Free n'envoie de toute façon
    // rien (filtré par forfait dans notification/match.ts), et le passage à Pro rogne à 3 secteurs / 2 régions
    // (voir internal.ts).
    ...sectors.map((s) => env.DB.prepare(`INSERT INTO alert_sectors (user_id, sector) VALUES (?, ?)`).bind(uid, s)),
    ...regions.map((r) => env.DB.prepare(`INSERT INTO alert_regions (user_id, region) VALUES (?, ?)`).bind(uid, r)),
  ]);

  return getProfile(env, auth);
}
