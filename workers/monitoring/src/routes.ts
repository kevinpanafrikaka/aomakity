import type { Env, WorkerEventRow, WorkerHealthRow } from "./types";

export async function getHealth(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT worker_name, status, latency_ms, checked_at FROM worker_health ORDER BY worker_name`).all<WorkerHealthRow>();
  return Response.json({ ok: true, health: results });
}

export async function getEvents(env: Env, url: URL): Promise<Response> {
  const workerName = url.searchParams.get("worker");
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") ?? "50") || 50));

  const query = workerName
    ? env.DB.prepare(`SELECT * FROM worker_events WHERE worker_name = ? ORDER BY created_at DESC LIMIT ?`).bind(workerName, limit)
    : env.DB.prepare(`SELECT * FROM worker_events ORDER BY created_at DESC LIMIT ?`).bind(limit);

  const { results } = await query.all<WorkerEventRow>();
  return Response.json({ ok: true, events: results });
}

export async function getStats(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT worker_name, COUNT(*) as event_count, MAX(created_at) as last_event_at
     FROM worker_events
     WHERE created_at > datetime('now', '-7 days')
     GROUP BY worker_name
     ORDER BY event_count DESC`
  ).all<{ worker_name: string; event_count: number; last_event_at: string }>();

  return Response.json({ ok: true, stats: results });
}
