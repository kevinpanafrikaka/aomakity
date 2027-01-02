import type { AuthedUser, Env, UpdateProfileRequest, UserProfileRow } from "./types";
import { normalizeWhatsapp } from "./phone";

export async function getProfile(env: Env, auth: AuthedUser): Promise<Response> {
  const user = await env.DB.prepare(
    `SELECT id, email, whatsapp_number, plan, email_verified, full_name, age, profession, referral_source,
       first_name, last_name, job_role, usage_mode, market_size, experience, city_region, city, free_description,
       profile_completed_at, avatar_key, space FROM users WHERE id = ?`
  )
    .bind(auth.userId)
    .first<UserProfileRow>();

  if (!user) return Response.json({ ok: false, error: { code: "not_found", message: "Utilisateur introuvable" } }, { status: 404 });

  const [company, sectors, regions, marketTypes] = await Promise.all([
    env.DB.prepare(`SELECT logo_key, cover_key, name, nature, city_region FROM companies WHERE id = ?`).bind(auth.companyId).first<{ logo_key: string | null; cover_key: string | null; name: string | null; nature: string | null; city_region: string | null }>(),
    env.DB.prepare(`SELECT sector FROM profile_sectors WHERE user_id = ?`).bind(auth.userId).all<{ sector: string }>(),
    env.DB.prepare(`SELECT region FROM profile_regions WHERE user_id = ?`).bind(auth.userId).all<{ region: string }>(),
    env.DB.prepare(`SELECT market_type FROM user_market_types WHERE user_id = ?`).bind(auth.userId).all<{ market_type: string }>(),
  ]);

  return Response.json({
    ok: true,
    user,
    profileCompleted: user.profile_completed_at !== null,
    space: user.space ?? null,
    avatarKey: user.avatar_key,
    companyLogoKey: company?.logo_key ?? null,
    companyCoverKey: company?.cover_key ?? null,
    companyName: company?.name ?? null,
    companyRegion: company?.city_region ?? null,
    // Organisation décrite (nature connue) : sinon l'app demande de la décrire une fois (26/12/2026).
    companyReady: company?.nature != null,
    profile: {
      sectors: sectors.results.map((r) => r.sector),
      regions: regions.results.map((r) => r.region),
      marketTypes: marketTypes.results.map((r) => r.market_type),
    },
    // Version admin (10/10/2026) : vient directement du jeton déjà décodé (auth.isAdmin), pas d'une nouvelle
    // requête — sert uniquement à afficher ou non le bouton « Passer en mode admin » côté frontend ; la vraie
    // vérification se refait côté serveur sur chaque route /api/admin/* (voir api-gateway/src/admin-guard.ts).
    isAdmin: auth.isAdmin,
  });
}

// Formulaire d'onboarding (après vérification d'email, voir notification/décision du
// 26/09/2026) : construit dynamiquement pour ne toucher que les champs fournis, plutôt
// qu'une requête par champ comme avant l'ajout de fullName/age/profession/referralSource.
const UPDATABLE_FIELDS: Record<string, keyof UpdateProfileRequest> = {
  whatsapp_number: "whatsappNumber",
  full_name: "fullName",
  age: "age",
  profession: "profession",
  referral_source: "referralSource",
};

export async function updateProfile(env: Env, auth: AuthedUser, body: UpdateProfileRequest): Promise<Response> {
  const columns = Object.keys(UPDATABLE_FIELDS).filter((column) => body[UPDATABLE_FIELDS[column] as keyof UpdateProfileRequest] !== undefined);

  if (body.whatsappNumber) {
    const normalized = normalizeWhatsapp(body.whatsappNumber);
    if (!normalized) {
      return Response.json(
        { ok: false, error: { code: "invalid_request", message: "Numéro WhatsApp invalide" } },
        { status: 400 }
      );
    }
    body = { ...body, whatsappNumber: normalized };
  }

  if (columns.length > 0) {
    const setClause = columns.map((column) => `${column} = ?`).join(", ");
    const values = columns.map((column) => body[UPDATABLE_FIELDS[column] as keyof UpdateProfileRequest]);

    await env.DB.prepare(`UPDATE users SET ${setClause}, updated_at = datetime('now') WHERE id = ?`)
      .bind(...values, auth.userId)
      .run();
  }
  return getProfile(env, auth);
}
