import type { Env, RegisterRequest } from "./types";
import { hashPassword } from "./password";
import { generateOpaqueToken, generateVerificationCode, hashToken } from "./tokens";
import { signAccessToken } from "./jwt";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, buildSetCookie } from "./cookies";

const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const VERIFICATION_CODE_TTL_SECONDS = 15 * 60;

export async function register(env: Env, body: RegisterRequest): Promise<Response> {
  const existing = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(body.email).first();
  if (existing) {
    return Response.json({ ok: false, error: { code: "email_taken", message: "Cet email est déjà utilisé" } }, { status: 409 });
  }

  const companyId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);
  const verificationCode = generateVerificationCode();
  const verificationCodeHash = await hashToken(verificationCode);
  const verificationCodeExpiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL_SECONDS * 1000).toISOString();
  // Pas de champ entreprise à l'inscription (décision du 26/09/2026) — nom provisoire
  // invisible pour l'utilisateur, remplacé par le vrai nom au passage à l'Entreprise
  // (voir user/src/company.ts, déjà découplé de l'inscription).
  const companyName = body.companyName ?? body.email.split("@")[0];

  await env.DB.batch([
    env.DB.prepare(`INSERT INTO companies (id, name) VALUES (?, ?)`).bind(companyId, companyName),
    env.DB.prepare(
      `INSERT INTO users (id, company_id, email, password_hash, email_verified, verification_code_hash, verification_code_expires_at, plan)
       VALUES (?, ?, ?, ?, 0, ?, ?, 'free')`
    ).bind(userId, companyId, body.email, passwordHash, verificationCodeHash, verificationCodeExpiresAt),
  ]);

  await env.NOTIFICATION.fetch("https://internal/send-verification-email", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email: body.email, code: verificationCode }),
  });

  const accessToken = await signAccessToken(env, { sub: userId, companyId, plan: "free" });
  const refreshToken = generateOpaqueToken();
  const refreshTokenHash = await hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000).toISOString();

  await env.DB.prepare(`INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), userId, refreshTokenHash, expiresAt)
    .run();

  const response = Response.json({ ok: true, userId, companyId });
  response.headers.append("Set-Cookie", buildSetCookie(ACCESS_TOKEN_COOKIE, accessToken, ACCESS_TOKEN_TTL_SECONDS));
  response.headers.append("Set-Cookie", buildSetCookie(REFRESH_TOKEN_COOKIE, refreshToken, REFRESH_TOKEN_TTL_SECONDS));
  return response;
}
