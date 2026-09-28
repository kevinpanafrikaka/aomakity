import type { Env } from "./types";
import { generateOpaqueToken, hashToken } from "./tokens";

const RESET_TOKEN_TTL_SECONDS = 60 * 60; // 1h — ce jeton permet une prise de contrôle du compte, donc plus court que le code de vérification email (15 min, voir register.ts) serait trop court à taper depuis un lien reçu par email.

export interface ForgotPasswordRequest {
  email: string;
}

// Toujours { ok: true }, que l'email existe ou non — sinon la route devient un moyen de
// vérifier quels emails sont inscrits (énumération de comptes).
export async function forgotPassword(env: Env, body: ForgotPasswordRequest): Promise<Response> {
  const user = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(body.email).first<{ id: string }>();

  if (user) {
    const token = generateOpaqueToken();
    const tokenHash = await hashToken(token);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_SECONDS * 1000).toISOString();

    await env.DB.prepare(`UPDATE users SET password_reset_token_hash = ?, password_reset_expires_at = ? WHERE id = ?`)
      .bind(tokenHash, expiresAt, user.id)
      .run();

    const resetUrl = `${env.FRONTEND_URL}/reinitialiser-mot-de-passe?token=${token}`;
    await env.NOTIFICATION.fetch("https://internal/send-password-reset-email", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email: body.email, resetUrl }),
    });
  }

  return Response.json({ ok: true });
}
