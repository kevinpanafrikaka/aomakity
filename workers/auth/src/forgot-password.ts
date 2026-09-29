import type { Env } from "./types";
import { generateVerificationCode, hashToken } from "./tokens";

// 10 min : ce code permet une prise de contrôle du compte, donc plus court que l'ancien lien (1 h).
// Un code se tape tout de suite depuis l'email ouvert sur le même appareil, contrairement à un
// lien qu'on retrouve plus tard.
export const RESET_CODE_TTL_SECONDS = 10 * 60;

export interface ForgotPasswordRequest {
  email: string;
}

// Toujours { ok: true }, que l'email existe ou non : sinon la route devient un moyen de
// vérifier quels emails sont inscrits (énumération de comptes).
export async function forgotPassword(env: Env, body: ForgotPasswordRequest): Promise<Response> {
  const user = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(body.email).first<{ id: string }>();

  if (user) {
    const code = generateVerificationCode();
    const codeHash = await hashToken(code);
    const expiresAt = new Date(Date.now() + RESET_CODE_TTL_SECONDS * 1000).toISOString();

    // Nouveau code = ancien code invalidé et compteur d'essais remis à zéro. Les colonnes
    // password_reset_token_hash / _expires_at sont réutilisées (voir migrations/010).
    await env.DB.prepare(
      `UPDATE users
       SET password_reset_token_hash = ?, password_reset_expires_at = ?, password_reset_attempts = 0
       WHERE id = ?`
    )
      .bind(codeHash, expiresAt, user.id)
      .run();

    await env.NOTIFICATION.fetch("https://internal/send-password-reset-email", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email: body.email, code }),
    });
  }

  return Response.json({ ok: true });
}
