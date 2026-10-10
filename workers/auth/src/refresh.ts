import type { Env } from "./types";
import { generateOpaqueToken, hashToken } from "./tokens";
import { signAccessToken } from "./jwt";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, buildClearCookie, buildSetCookie, getCookie } from "./cookies";

const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

interface SessionRow {
  session_id: string;
  user_id: string;
  company_id: string;
  plan: "free" | "pro" | "entreprise";
  is_admin: number;
}

export async function refresh(env: Env, request: Request): Promise<Response> {
  const refreshToken = getCookie(request, REFRESH_TOKEN_COOKIE);
  if (!refreshToken) return unauthorized();

  const refreshTokenHash = await hashToken(refreshToken);
  const session = await env.DB.prepare(
    `SELECT s.id as session_id, s.user_id, u.company_id, u.plan, u.is_admin
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.refresh_token_hash = ? AND s.expires_at > datetime('now')`
  )
    .bind(refreshTokenHash)
    .first<SessionRow>();

  if (!session) return unauthorized();

  // Rotation du refresh token à chaque utilisation — limite la fenêtre de rejeu si un token fuite.
  const newRefreshToken = generateOpaqueToken();
  const newRefreshTokenHash = await hashToken(newRefreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000).toISOString();

  await env.DB.batch([
    env.DB.prepare(`DELETE FROM sessions WHERE id = ?`).bind(session.session_id),
    env.DB.prepare(`INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at) VALUES (?, ?, ?, ?)`).bind(
      crypto.randomUUID(),
      session.user_id,
      newRefreshTokenHash,
      expiresAt
    ),
  ]);

  const accessToken = await signAccessToken(env, {
    sub: session.user_id,
    companyId: session.company_id,
    plan: session.plan,
    isAdmin: session.is_admin === 1,
  });

  const response = Response.json({ ok: true });
  response.headers.append("Set-Cookie", buildSetCookie(ACCESS_TOKEN_COOKIE, accessToken, ACCESS_TOKEN_TTL_SECONDS));
  response.headers.append("Set-Cookie", buildSetCookie(REFRESH_TOKEN_COOKIE, newRefreshToken, REFRESH_TOKEN_TTL_SECONDS));
  return response;
}

function unauthorized(): Response {
  const response = Response.json({ ok: false, error: { code: "unauthorized", message: "Session invalide ou expirée" } }, { status: 401 });
  response.headers.append("Set-Cookie", buildClearCookie(ACCESS_TOKEN_COOKIE));
  response.headers.append("Set-Cookie", buildClearCookie(REFRESH_TOKEN_COOKIE));
  return response;
}
