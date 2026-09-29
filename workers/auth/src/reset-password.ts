import type { Env } from "./types";
import { hashPassword } from "./password";
import { hashToken } from "./tokens";

// Volontairement bas : un code à 6 chiffres n'a que 1 million de combinaisons (voir
// migrations/010-password-reset-code.sql).
const MAX_ATTEMPTS = 5;

export interface ResetPasswordRequest {
  email: string;
  code: string;
  newPassword: string;
}

// Une seule réponse d'échec, identique pour un email inconnu, un code expiré, faux ou épuisé :
// distinguer ces cas révélerait quels emails ont un compte.
function invalidCode(): Response {
  return Response.json(
    { ok: false, error: { code: "invalid_code", message: "Code invalide ou expiré. Redemande un nouveau code." } },
    { status: 401 }
  );
}

export async function resetPassword(env: Env, body: ResetPasswordRequest): Promise<Response> {
  if (!body.email || !body.code || !body.newPassword || body.newPassword.length < 8) {
    return Response.json(
      { ok: false, error: { code: "invalid_request", message: "Mot de passe trop court (8 caractères minimum)" } },
      { status: 400 }
    );
  }

  const user = await env.DB.prepare(
    `SELECT id, password_reset_token_hash, password_reset_expires_at, password_reset_attempts
     FROM users WHERE email = ?`
  )
    .bind(body.email)
    .first<{
      id: string;
      password_reset_token_hash: string | null;
      password_reset_expires_at: string | null;
      password_reset_attempts: number;
    }>();

  if (
    !user ||
    !user.password_reset_token_hash ||
    !user.password_reset_expires_at ||
    new Date(user.password_reset_expires_at).getTime() < Date.now() ||
    user.password_reset_attempts >= MAX_ATTEMPTS
  ) {
    return invalidCode();
  }

  if ((await hashToken(body.code.trim())) !== user.password_reset_token_hash) {
    await env.DB.prepare(`UPDATE users SET password_reset_attempts = password_reset_attempts + 1 WHERE id = ?`)
      .bind(user.id)
      .run();
    return invalidCode();
  }

  const passwordHash = await hashPassword(body.newPassword);

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE users
       SET password_hash = ?, password_reset_token_hash = NULL, password_reset_expires_at = NULL, password_reset_attempts = 0
       WHERE id = ?`
    ).bind(passwordHash, user.id),
    // Un mot de passe compromis (c'est le scénario même de cette route) doit invalider
    // toute session déjà ouverte ailleurs, pas seulement empêcher de futures connexions.
    env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.id),
  ]);

  return Response.json({ ok: true });
}
