import type { Env } from "./types";

// Fenêtre fixe (pas glissante) : plus simple, largement suffisant pour freiner un abus
// automatisé sur une route publique — pas besoin de précision à la seconde près.
export async function checkRateLimit(env: Env, key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const now = Date.now();
  const row = await env.DB.prepare(`SELECT count, window_start FROM rate_limits WHERE key = ?`).bind(key).first<{
    count: number;
    window_start: string;
  }>();

  if (!row || now - new Date(row.window_start).getTime() > windowSeconds * 1000) {
    await env.DB.prepare(
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`
    )
      .bind(key)
      .run();
    return true;
  }

  if (row.count >= limit) return false;

  await env.DB.prepare(`UPDATE rate_limits SET count = count + 1 WHERE key = ?`).bind(key).run();
  return true;
}

// CF-Connecting-IP est fiable sur Cloudflare (posé par l'edge, pas falsifiable par le
// client) — fallback improbable si jamais absent (ex: appel interne).
export function clientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP") ?? "unknown";
}

export function tooManyRequests(): Response {
  return Response.json(
    { ok: false, error: { code: "too_many_requests", message: "Trop de tentatives, réessaie plus tard" } },
    { status: 429 }
  );
}
