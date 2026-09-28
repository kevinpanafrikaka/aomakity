import type { Env } from "./types";
import { generateOpaqueToken, hashToken } from "./tokens";

// Page de réinitialisation du frontend (route /reinitialiser). À changer avec le domaine
// personnalisé (makony.paanahub.com) quand il sera branché.
const FRONTEND_PUBLIC_URL = "https://frontend.makony.workers.dev";
const RESET_TOKEN_TTL_SECONDS = 60 * 60; // 1h — plus court que verification_token (sans expiration), car ce jeton permet une prise de contrôle du compte.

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

    const resetUrl = `${FRONTEND_PUBLIC_URL}/reinitialiser?token=${token}`;
    await env.NOTIFICATION.fetch("https://internal/send-password-reset-email", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email: body.email, resetUrl }),
    });
  }

  return Response.json({ ok: true });
}
