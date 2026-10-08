import type { AuthedUser, Env } from "./types";

// Compteurs d'interaction des cartes AOM Radar (08/10/2026, même mécanique que project-stats.ts pour AOM Projets,
// mais clée sur planned_procurements.id (entier) et migrations/071-planned-interactions.sql) : pas de « download »,
// un marché prévu n'a pas de PDF.
export interface PlannedInteractionStats {
  views: number;
  shares: number;
  saves: number;
  opens: number; // clics sur « Voir le plan d'origine »
}

const KINDS = ["view", "share", "open"] as const;
type Kind = (typeof KINDS)[number];

const BOT_PATTERN = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|headless/i;

export async function recordPlannedEvent(env: Env, request: Request, auth: AuthedUser | null, id: string): Promise<Response> {
  const plannedId = Number(id);
  if (!Number.isInteger(plannedId)) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "Identifiant invalide" } }, { status: 400 });
  }
  const body = (await request.json().catch(() => null)) as { kind?: string; visitor?: string } | null;
  const kind = body?.kind as Kind | undefined;
  if (!kind || !KINDS.includes(kind)) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "Type d'événement invalide" } }, { status: 400 });
  }
  if (BOT_PATTERN.test(request.headers.get("User-Agent") ?? "")) return Response.json({ ok: true, counted: false });

  let visitor: string;
  if (auth) visitor = `u:${auth.userId}`;
  else if (body?.visitor && /^[A-Za-z0-9-]{8,64}$/.test(body.visitor)) visitor = `a:${body.visitor}`;
  else return Response.json({ ok: false, error: { code: "bad_request", message: "Identifiant de visiteur invalide" } }, { status: 400 });

  const day = new Date().toISOString().slice(0, 10);
  const result = await env.DB.prepare(
    `INSERT OR IGNORE INTO planned_events (planned_id, kind, visitor, day) SELECT id, ?, ?, ? FROM planned_procurements WHERE id = ?`
  )
    .bind(kind, visitor, day, plannedId)
    .run();
  return Response.json({ ok: true, counted: (result.meta.changes ?? 0) > 0 });
}

export async function togglePlannedSave(env: Env, auth: AuthedUser, id: string): Promise<Response> {
  const plannedId = Number(id);
  if (!Number.isInteger(plannedId)) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "Identifiant invalide" } }, { status: 400 });
  }
  const plan = await env.DB.prepare(`SELECT id FROM planned_procurements WHERE id = ?`).bind(plannedId).first();
  if (!plan) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Marché prévu introuvable" } }, { status: 404 });
  }

  const existing = await env.DB.prepare(`SELECT id FROM planned_favorites WHERE user_id = ? AND planned_id = ?`)
    .bind(auth.userId, plannedId)
    .first<{ id: string }>();

  if (existing) {
    await env.DB.prepare(`DELETE FROM planned_favorites WHERE id = ?`).bind(existing.id).run();
    return Response.json({ ok: true, saved: false });
  }

  await env.DB.prepare(`INSERT INTO planned_favorites (id, user_id, planned_id) VALUES (?, ?, ?)`)
    .bind(crypto.randomUUID(), auth.userId, plannedId)
    .run();
  return Response.json({ ok: true, saved: true });
}

const placeholders = (n: number) => Array(n).fill("?").join(",");

export async function attachPlannedStats<T extends { id: number }>(
  env: Env,
  items: T[],
  auth: AuthedUser | null
): Promise<Array<T & { stats: PlannedInteractionStats; saved?: boolean }>> {
  if (items.length === 0) return [];
  const ids = items.map((p) => p.id);
  const marks = placeholders(ids.length);

  const [events, saves, mine] = await Promise.all([
    env.DB.prepare(`SELECT planned_id, kind, COUNT(*) AS n FROM planned_events WHERE planned_id IN (${marks}) GROUP BY planned_id, kind`)
      .bind(...ids)
      .all<{ planned_id: number; kind: Kind; n: number }>(),
    env.DB.prepare(`SELECT planned_id, COUNT(*) AS n FROM planned_favorites WHERE planned_id IN (${marks}) GROUP BY planned_id`)
      .bind(...ids)
      .all<{ planned_id: number; n: number }>(),
    auth
      ? env.DB.prepare(`SELECT planned_id FROM planned_favorites WHERE user_id = ? AND planned_id IN (${marks})`)
          .bind(auth.userId, ...ids)
          .all<{ planned_id: number }>()
      : Promise.resolve(null),
  ]);

  const stats = new Map<number, PlannedInteractionStats>(ids.map((id) => [id, { views: 0, shares: 0, saves: 0, opens: 0 }]));
  for (const row of events.results) {
    const s = stats.get(row.planned_id);
    if (!s) continue;
    if (row.kind === "view") s.views = row.n;
    else if (row.kind === "share") s.shares = row.n;
    else s.opens = row.n;
  }
  for (const row of saves.results) {
    const s = stats.get(row.planned_id);
    if (s) s.saves = row.n;
  }
  const savedIds = mine ? new Set(mine.results.map((r) => r.planned_id)) : null;

  return items.map((p) => ({
    ...p,
    stats: stats.get(p.id) as PlannedInteractionStats,
    ...(savedIds ? { saved: savedIds.has(p.id) } : {}),
  }));
}
