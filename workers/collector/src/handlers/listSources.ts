import type { Env } from "../types";

export async function listSources(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    "SELECT id, name, url, type, active, last_success_at, last_error_at, created_at FROM sources ORDER BY name"
  ).all();

  return Response.json({ ok: true, data: results });
}
