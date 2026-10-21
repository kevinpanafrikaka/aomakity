import type { AuthedUser, Env } from "./types";

// Compteurs d'interaction (vues, téléchargements, partages, enregistrés). Voir migrations/017-interactions.sql.
export interface TenderStats {
  views: number;
  downloads: number;
  shares: number;
  saves: number;
  opens: number; // clics sur « Voir l'annonce »
}

const KINDS = ["view", "download", "share", "open"] as const;
type Kind = (typeof KINDS)[number];

// Aperçus de liens (WhatsApp, Facebook…), moteurs et robots : ne comptent pas comme des vues.
const BOT_PATTERN = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|headless/i;

export async function recordEvent(env: Env, request: Request, auth: AuthedUser | null, tenderId: string): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { kind?: string; visitor?: string } | null;
  const kind = body?.kind as Kind | undefined;
  if (!kind || !KINDS.includes(kind)) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "Type d'événement invalide" } }, { status: 400 });
  }
  // Robots : on répond « ok » sans rien enregistrer.
  if (BOT_PATTERN.test(request.headers.get("User-Agent") ?? "")) return Response.json({ ok: true, counted: false });

  let visitor: string;
  if (auth) visitor = `u:${auth.userId}`;
  else if (body?.visitor && /^[A-Za-z0-9-]{8,64}$/.test(body.visitor)) visitor = `a:${body.visitor}`;
  else return Response.json({ ok: false, error: { code: "bad_request", message: "Identifiant de visiteur invalide" } }, { status: 400 });

  const day = new Date().toISOString().slice(0, 10);
  // INSERT … SELECT : n'enregistre que si l'AO existe ; OR IGNORE : la clé primaire dédoublonne par jour.
  const result = await env.DB.prepare(
    `INSERT OR IGNORE INTO tender_events (tender_id, kind, visitor, day) SELECT id, ?, ?, ? FROM tenders WHERE id = ?`
  )
    .bind(kind, visitor, day, tenderId)
    .run();
  return Response.json({ ok: true, counted: (result.meta.changes ?? 0) > 0 });
}

// Ce que la personne connectée a déjà fait sur un AO (affiché en vert sur la carte).
export interface MyActions {
  download: boolean;
  share: boolean;
  open: boolean;
}

const placeholders = (n: number) => Array(n).fill("?").join(",");

// Ajoute `stats` (et `saved` si l'utilisateur est connu) à chaque AO, en quatre requêtes quel que soit le nombre d'AO.
export async function attachStats<T extends { id: string }>(
  env: Env,
  tenders: T[],
  auth: AuthedUser | null
): Promise<Array<T & { stats: TenderStats; saved?: boolean; mine?: MyActions }>> {
  if (tenders.length === 0) return [];
  const ids = tenders.map((t) => t.id);
  const marks = placeholders(ids.length);

  const [events, saves, mine, done] = await Promise.all([
    env.DB.prepare(`SELECT tender_id, kind, COUNT(*) AS n FROM tender_events WHERE tender_id IN (${marks}) GROUP BY tender_id, kind`)
      .bind(...ids)
      .all<{ tender_id: string; kind: Kind; n: number }>(),
    env.DB.prepare(`SELECT tender_id, COUNT(*) AS n FROM favorites WHERE tender_id IN (${marks}) GROUP BY tender_id`)
      .bind(...ids)
      .all<{ tender_id: string; n: number }>(),
    auth
      ? env.DB.prepare(`SELECT tender_id FROM favorites WHERE user_id = ? AND tender_id IN (${marks})`)
          .bind(auth.userId, ...ids)
          .all<{ tender_id: string }>()
      : Promise.resolve(null),
    auth
      ? env.DB.prepare(
          `SELECT DISTINCT tender_id, kind FROM tender_events WHERE visitor = ? AND kind IN ('download','share','open') AND tender_id IN (${marks})`
        )
          .bind(`u:${auth.userId}`, ...ids)
          .all<{ tender_id: string; kind: Kind }>()
      : Promise.resolve(null),
  ]);

  const stats = new Map<string, TenderStats>(ids.map((id) => [id, { views: 0, downloads: 0, shares: 0, saves: 0, opens: 0 }]));
  for (const row of events.results) {
    const s = stats.get(row.tender_id);
    if (!s) continue;
    if (row.kind === "view") s.views = row.n;
    else if (row.kind === "download") s.downloads = row.n;
    else if (row.kind === "share") s.shares = row.n;
    else s.opens = row.n;
  }
  for (const row of saves.results) {
    const s = stats.get(row.tender_id);
    if (s) s.saves = row.n;
  }
  const savedIds = mine ? new Set(mine.results.map((r) => r.tender_id)) : null;

  const doneBy = new Map<string, MyActions>();
  for (const row of done?.results ?? []) {
    const a = doneBy.get(row.tender_id) ?? { download: false, share: false, open: false };
    if (row.kind === "download" || row.kind === "share" || row.kind === "open") a[row.kind] = true;
    doneBy.set(row.tender_id, a);
  }

  return tenders.map((t) => ({
    ...t,
    stats: stats.get(t.id) as TenderStats,
    ...(savedIds ? { saved: savedIds.has(t.id) } : {}),
    ...(done ? { mine: doneBy.get(t.id) ?? { download: false, share: false, open: false } } : {}),
  }));
}
