import type { Env } from "./types";
import { hashToken } from "./tokens";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, buildClearCookie, getCookie } from "./cookies";

export async function logout(env: Env, request: Request): Promise<Response> {
  const refreshToken = getCookie(request, REFRESH_TOKEN_COOKIE);
  if (refreshToken) {
    const refreshTokenHash = await hashToken(refreshToken);
    await env.DB.prepare(`DELETE FROM sessions WHERE refresh_token_hash = ?`).bind(refreshTokenHash).run();
  }

  const response = Response.json({ ok: true });
  response.headers.append("Set-Cookie", buildClearCookie(ACCESS_TOKEN_COOKIE));
  response.headers.append("Set-Cookie", buildClearCookie(REFRESH_TOKEN_COOKIE));
  return response;
}
