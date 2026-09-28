import type { Env } from "../types";

export async function toggleSource(env: Env, sourceId: string): Promise<Response> {
  const existing = await env.DB.prepare("SELECT id, active FROM sources WHERE id = ?")
    .bind(sourceId)
    .first<{ id: string; active: number }>();

  if (!existing) {
    return Response.json(
      { ok: false, error: { code: "not_found", message: `Source ${sourceId} introuvable` } },
      { status: 404 }
    );
  }

  const nextActive = existing.active ? 0 : 1;
  await env.DB.prepare("UPDATE sources SET active = ? WHERE id = ?")
    .bind(nextActive, sourceId)
    .run();

  return Response.json({ ok: true, data: { id: sourceId, active: nextActive } });
}
