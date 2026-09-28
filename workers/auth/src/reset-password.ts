import type { Env } from "./types";
import { hashPassword } from "./password";
import { hashToken } from "./tokens";

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export async function resetPassword(env: Env, body: ResetPasswordRequest): Promise<Response> {
  if (!body.token || !body.newPassword || body.newPassword.length < 8) {
    return Response.json(
      { ok: false, error: { code: "invalid_request", message: "Mot de passe trop court (8 caractères minimum)" } },
      { status: 400 }
    );
  }

  const tokenHash = await hashToken(body.token);
  const user = await env.DB.prepare(
    `SELECT id FROM users WHERE password_reset_token_hash = ? AND password_reset_expires_at > datetime('now')`
  )
    .bind(tokenHash)
    .first<{ id: string }>();

  if (!user) {
    return Response.json(
      { ok: false, error: { code: "invalid_token", message: "Lien invalide ou expiré" } },
      { status: 401 }
    );
  }

  const passwordHash = await hashPassword(body.newPassword);

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE users SET password_hash = ?, password_reset_token_hash = NULL, password_reset_expires_at = NULL WHERE id = ?`
    ).bind(passwordHash, user.id),
    // Un mot de passe compromis (c'est le scénario même de cette route) doit invalider
    // toute session déjà ouverte ailleurs, pas seulement empêcher de futures connexions.
    env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.id),
  ]);

  return Response.json({ ok: true });
}
