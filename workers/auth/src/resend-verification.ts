import type { Env, UserRow } from "./types";
import { generateVerificationCode, hashToken } from "./tokens";
import { getCookie, ACCESS_TOKEN_COOKIE } from "./cookies";
import { verifyAccessToken } from "./jwt";
import { checkRateLimit, tooManyRequests } from "./rate-limit";
import { VERIFICATION_CODE_TTL_SECONDS } from "./register";

// Identifie l'utilisateur via son cookie de session plutôt que de demander l'email en
// paramètre — évite d'exposer un endpoint public d'énumération d'emails, et l'utilisateur
// est de toute façon déjà connecté juste après l'inscription (voir register.ts).
export async function resendVerification(env: Env, request: Request): Promise<Response> {
  const token = getCookie(request, ACCESS_TOKEN_COOKIE);
  if (!token) {
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
  }

  const payload = await verifyAccessToken(env, token);
  if (!payload) {
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
  }

  const user = await env.DB.prepare(`SELECT id, email, email_verified FROM users WHERE id = ?`)
    .bind(payload.sub)
    .first<Pick<UserRow, "id" | "email" | "email_verified">>();
  if (!user) {
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
  }
  if (user.email_verified) {
    return Response.json({ ok: true, alreadyVerified: true });
  }

  // Par utilisateur (pas par IP) : un renvoi coûte un vrai envoi Brevo, la limite doit
  // suivre le compte plutôt qu'une adresse IP partagée (CGNAT, courant sur mobile en Guinée).
  if (!(await checkRateLimit(env, `resend-verification:user:${user.id}`, 3, 600))) return tooManyRequests();

  // Nouveau code + compteur de tentatives réinitialisé à chaque renvoi : invalide l'ancien
  // code plutôt que de le réutiliser.
  const verificationCode = generateVerificationCode();
  const verificationCodeHash = await hashToken(verificationCode);
  const verificationCodeExpiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL_SECONDS * 1000).toISOString();

  await env.DB.prepare(
    `UPDATE users
     SET verification_code_hash = ?, verification_code_expires_at = ?, verification_code_attempts = 0
     WHERE id = ?`
  )
    .bind(verificationCodeHash, verificationCodeExpiresAt, user.id)
    .run();

  await env.NOTIFICATION.fetch("https://internal/send-verification-email", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, code: verificationCode }),
  });

  return Response.json({ ok: true, alreadyVerified: false });
}
