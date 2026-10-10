import type { Env, LoginRequest, UserRow } from "./types";
import { verifyPassword } from "./password";
import { generateOpaqueToken, hashToken } from "./tokens";
import { signAccessToken } from "./jwt";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, buildSetCookie } from "./cookies";

const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

export async function login(env: Env, body: LoginRequest): Promise<Response> {
  const user = await env.DB.prepare(
    `SELECT id, company_id, email, password_hash, email_verified, plan, is_admin FROM users WHERE email = ?`
  )
    .bind(body.email)
    .first<UserRow>();

  // Message générique volontairement identique dans les deux cas pour ne pas révéler
  // si un email existe en base (énumération de comptes).
  const invalidCredentials = () =>
    Response.json({ ok: false, error: { code: "invalid_credentials", message: "Email ou mot de passe incorrect" } }, { status: 401 });

  if (!user) return invalidCredentials();
  if (!(await verifyPassword(body.password, user.password_hash))) return invalidCredentials();

  const accessToken = await signAccessToken(env, { sub: user.id, companyId: user.company_id, plan: user.plan, isAdmin: user.is_admin === 1 });
  const refreshToken = generateOpaqueToken();
  const refreshTokenHash = await hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000).toISOString();

  await env.DB.prepare(`INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), user.id, refreshTokenHash, expiresAt)
    .run();

  const response = Response.json({ ok: true, userId: user.id, companyId: user.company_id });
  response.headers.append("Set-Cookie", buildSetCookie(ACCESS_TOKEN_COOKIE, accessToken, ACCESS_TOKEN_TTL_SECONDS));
  response.headers.append("Set-Cookie", buildSetCookie(REFRESH_TOKEN_COOKIE, refreshToken, REFRESH_TOKEN_TTL_SECONDS));
  return response;
}
