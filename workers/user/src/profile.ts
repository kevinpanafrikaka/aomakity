import type { AuthedUser, Env, UpdateProfileRequest, UserProfileRow } from "./types";

export async function getProfile(env: Env, auth: AuthedUser): Promise<Response> {
  const user = await env.DB.prepare(
    `SELECT id, email, whatsapp_number, plan, email_verified, full_name, age, profession, referral_source FROM users WHERE id = ?`
  )
    .bind(auth.userId)
    .first<UserProfileRow>();

  if (!user) return Response.json({ ok: false, error: { code: "not_found", message: "Utilisateur introuvable" } }, { status: 404 });
  return Response.json({ ok: true, user });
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

  if (columns.length > 0) {
    const setClause = columns.map((column) => `${column} = ?`).join(", ");
    const values = columns.map((column) => body[UPDATABLE_FIELDS[column] as keyof UpdateProfileRequest]);

    await env.DB.prepare(`UPDATE users SET ${setClause}, updated_at = datetime('now') WHERE id = ?`)
      .bind(...values, auth.userId)
      .run();
  }
  return getProfile(env, auth);
}
