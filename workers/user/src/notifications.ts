import type { AuthedUser, Env } from "./types";

// Notifications de la cloche (30/09/2026). Deux sources : le rapport du jour (Pro et Entreprise, écrit par le worker
// notification) et les annonces d'AOMakity (tous les forfaits, saisies à la main dans `announcements`).
// Historique affiché : 30 jours.
const WINDOW = "-30 days";

interface ReportRow {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  data: string | null;
  created_at: string;
  read_at: string | null;
}
interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  link: string | null;
  created_at: string;
  is_read: number;
}

// Types rangés dans la table notifications (les annonces ont la leur).
const STORED_TYPES = ["report", "follow", "reminder", "team", "account", "application", "evaluate"];

function typeOfLink(link: string): "account" | "application" | "evaluate" | null {
  if (link === "/app/solde") return "account";
  if (link.startsWith("/app/candidature/")) return "application";
  if (link.startsWith("/app/emetteur/publications/")) return "evaluate";
  return null;
}

export async function listInbox(env: Env, auth: AuthedUser): Promise<Response> {
  const paid = auth.plan === "pro" || auth.plan === "entreprise";
  const [reports, announcements] = await Promise.all([
    // Rapports, suivis et rappels : Pro et Entreprise. Les notifications d'équipe (invitation, retrait…) concernent aussi un
    // compte Free : on ne lui retire pas l'invitation qu'on lui a envoyée.
    env.DB.prepare(
      `SELECT id, kind, title, body, data, created_at, read_at FROM notifications
       WHERE user_id = ? AND created_at >= datetime('now', ?) AND (kind = 'team' OR ? = 1) ORDER BY created_at DESC LIMIT 60`
    )
      .bind(auth.userId, WINDOW, paid ? 1 : 0)
      .all<ReportRow>(),
    env.DB.prepare(
      `SELECT a.id, a.title, a.body, a.link, a.created_at,
              (SELECT COUNT(*) FROM announcement_reads r WHERE r.announcement_id = a.id AND r.user_id = ?) AS is_read
       FROM announcements a WHERE a.created_at >= datetime('now', ?) ORDER BY a.created_at DESC LIMIT 30`
    )
      .bind(auth.userId, WINDOW)
      .all<AnnouncementRow>(),
  ]);

  const items = [
    ...reports.results.map((r) => {
      let tenderIds: string[] = [];
      let meta: { avatar?: unknown; deadline?: string } = {};
      // /notify-user enregistre tout sous kind « team » : le lien dit de quoi parle le message (typeOfLink).
      let type: "report" | "follow" | "reminder" | "team" | "account" | "application" | "evaluate" = r.kind === "followed" ? "follow" : r.kind === "fav_reminder" ? "reminder" : r.kind === "team" ? "team" : "report";
      let link: string | null = r.kind === "team" ? "/app/equipe" : null;
      try {
        const data = JSON.parse(r.data ?? "{}") as { tenderIds?: string[]; avatar?: unknown; deadline?: string; link?: string };
        const typed = r.kind === "team" && data.link ? typeOfLink(data.link) : null;
        if (typed && data.link) {
          type = typed;
          link = data.link;
        }
        tenderIds = data.tenderIds ?? [];
        meta = { avatar: data.avatar ?? undefined, deadline: typeof data.deadline === "string" ? data.deadline : undefined };
      } catch {
        tenderIds = [];
      }
      return { id: r.id, type, title: r.title, body: r.body, link, tenderIds, meta, createdAt: r.created_at, read: r.read_at !== null };
    }),
    ...announcements.results.map((a) => ({
      id: a.id,
      type: "announcement" as const,
      title: a.title,
      body: a.body,
      link: a.link,
      tenderIds: [] as string[],
      meta: {} as { avatar?: unknown; deadline?: string },
      createdAt: a.created_at,
      read: a.is_read > 0,
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return Response.json({ ok: true, items, unread: items.filter((i) => !i.read).length });
}

export async function markRead(env: Env, auth: AuthedUser, body: { type?: string; id?: string }): Promise<Response> {
  if (!body.id || !body.type || !(STORED_TYPES.includes(body.type) || body.type === "announcement")) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "Notification inconnue" } }, { status: 400 });
  }
  if (body.type !== "announcement") {
    await env.DB.prepare(`UPDATE notifications SET read_at = datetime('now') WHERE id = ? AND user_id = ? AND read_at IS NULL`).bind(body.id, auth.userId).run();
  } else {
    await env.DB.prepare(`INSERT OR IGNORE INTO announcement_reads (user_id, announcement_id) SELECT ?, id FROM announcements WHERE id = ?`).bind(auth.userId, body.id).run();
  }
  return Response.json({ ok: true });
}

export async function markAllRead(env: Env, auth: AuthedUser): Promise<Response> {
  await env.DB.batch([
    env.DB.prepare(`UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL`).bind(auth.userId),
    env.DB.prepare(`INSERT OR IGNORE INTO announcement_reads (user_id, announcement_id) SELECT ?, id FROM announcements`).bind(auth.userId),
  ]);
  return Response.json({ ok: true });
}
