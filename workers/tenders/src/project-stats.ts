import type { AuthedUser, Env } from "./types";

// Compteurs d'interaction des projets AOM Projets (08/10/2026, même mécanique que stats.ts pour les AO, mais clée
// sur dev_projects.aid et migrations/068-project-interactions.sql) : pas de « download », un projet n'a pas de PDF.
export interface ProjectStats {
  views: number;
  shares: number;
  saves: number;
  opens: number; // clics sur « Voir la fiche d'origine »
}

const KINDS = ["view", "share", "open"] as const;
type Kind = (typeof KINDS)[number];

const BOT_PATTERN = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|headless/i;

export async function recordProjectEvent(env: Env, request: Request, auth: AuthedUser | null, aid: string): Promise<Response> {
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
    `INSERT OR IGNORE INTO project_events (project_aid, kind, visitor, day) SELECT aid, ?, ?, ? FROM dev_projects WHERE aid = ?`
  )
    .bind(kind, visitor, day, aid)
    .run();
  return Response.json({ ok: true, counted: (result.meta.changes ?? 0) > 0 });
}

export async function toggleProjectSave(env: Env, auth: AuthedUser, aid: string): Promise<Response> {
  const project = await env.DB.prepare(`SELECT aid FROM dev_projects WHERE aid = ?`).bind(aid).first();
  if (!project) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Projet introuvable" } }, { status: 404 });
  }

  const existing = await env.DB.prepare(`SELECT id FROM project_favorites WHERE user_id = ? AND project_aid = ?`)
    .bind(auth.userId, aid)
    .first<{ id: string }>();

  if (existing) {
    await env.DB.prepare(`DELETE FROM project_favorites WHERE id = ?`).bind(existing.id).run();
    return Response.json({ ok: true, saved: false });
  }

  await env.DB.prepare(`INSERT INTO project_favorites (id, user_id, project_aid) VALUES (?, ?, ?)`)
    .bind(crypto.randomUUID(), auth.userId, aid)
    .run();
  return Response.json({ ok: true, saved: true });
}

const placeholders = (n: number) => Array(n).fill("?").join(",");

export async function attachProjectStats<T extends { aid: string }>(
  env: Env,
  projects: T[],
  auth: AuthedUser | null
): Promise<Array<T & { stats: ProjectStats; saved?: boolean }>> {
  if (projects.length === 0) return [];
  const ids = projects.map((p) => p.aid);
  const marks = placeholders(ids.length);

  const [events, saves, mine] = await Promise.all([
    env.DB.prepare(`SELECT project_aid, kind, COUNT(*) AS n FROM project_events WHERE project_aid IN (${marks}) GROUP BY project_aid, kind`)
      .bind(...ids)
      .all<{ project_aid: string; kind: Kind; n: number }>(),
    env.DB.prepare(`SELECT project_aid, COUNT(*) AS n FROM project_favorites WHERE project_aid IN (${marks}) GROUP BY project_aid`)
      .bind(...ids)
      .all<{ project_aid: string; n: number }>(),
    auth
      ? env.DB.prepare(`SELECT project_aid FROM project_favorites WHERE user_id = ? AND project_aid IN (${marks})`)
          .bind(auth.userId, ...ids)
          .all<{ project_aid: string }>()
      : Promise.resolve(null),
  ]);

  const stats = new Map<string, ProjectStats>(ids.map((id) => [id, { views: 0, shares: 0, saves: 0, opens: 0 }]));
  for (const row of events.results) {
    const s = stats.get(row.project_aid);
    if (!s) continue;
    if (row.kind === "view") s.views = row.n;
    else if (row.kind === "share") s.shares = row.n;
    else s.opens = row.n;
  }
  for (const row of saves.results) {
    const s = stats.get(row.project_aid);
    if (s) s.saves = row.n;
  }
  const savedIds = mine ? new Set(mine.results.map((r) => r.project_aid)) : null;

  return projects.map((p) => ({
    ...p,
    stats: stats.get(p.aid) as ProjectStats,
    ...(savedIds ? { saved: savedIds.has(p.aid) } : {}),
  }));
}
