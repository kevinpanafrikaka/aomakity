import type { AuthedUser, Env } from "./types";
import { membershipOf } from "./team";

// Messagerie d'équipe (19/10/2026, décisions de Kevin ; modèle de données dans migrations/082-messaging.sql).
//
// Périmètre : l'équipe (l'admin + ses membres). Un salon commun et des messages privés entre deux membres (l'admin ne
// lit pas les privés des autres). Tous les forfaits peuvent écrire. Un appel d'offres peut être joint à un message.
//
// Qui peut lire une conversation n'est jamais stocké : à chaque requête on recalcule l'équipe de la personne depuis
// team_members et on compare à l'équipe de la conversation. Quelqu'un qui quitte l'équipe perd l'accès sans rien à nettoyer.
// Une conversation à laquelle on n'a pas droit répond « introuvable » (on ne révèle pas son existence).
//
// Les dates sont des chaînes ISO 8601 écrites ici (jamais datetime('now')) : elles se comparent entre elles.

const MAX_BODY = 2000;
const PAGE_DEFAULT = 50;
const PAGE_MAX = 100;
const MAX_PER_MINUTE = 20;
const TENDER_ID = /^[A-Za-z0-9._:-]{3,120}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

function fail(status: number, code: string, message: string): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

const notFound = () => fail(404, "not_found", "Conversation introuvable");

interface Team {
  adminId: string;
  memberIds: string[]; // l'admin en premier, puis les membres
}

async function teamOf(env: Env, userId: string): Promise<Team> {
  const membership = await membershipOf(env, userId);
  const adminId = membership?.admin_id ?? userId;
  const { results } = await env.DB.prepare(`SELECT user_id FROM team_members WHERE admin_id = ? ORDER BY joined_at`).bind(adminId).all<{ user_id: string }>();
  return { adminId, memberIds: [adminId, ...results.map((r) => r.user_id)] };
}

// Noms et photos affichés aux coéquipiers : jamais l'adresse email (ils ne la connaissent pas forcément).
interface Person {
  name: string;
  avatarKey: string | null;
}
async function peopleOf(env: Env, ids: string[]): Promise<Map<string, Person>> {
  const map = new Map<string, Person>();
  if (ids.length === 0) return map;
  const marks = ids.map(() => "?").join(", ");
  const { results } = await env.DB.prepare(`SELECT id, first_name, last_name, full_name, avatar_key FROM users WHERE id IN (${marks})`)
    .bind(...ids)
    .all<{ id: string; first_name: string | null; last_name: string | null; full_name: string | null; avatar_key: string | null }>();
  for (const r of results) {
    map.set(r.id, { name: [r.first_name, r.last_name].filter(Boolean).join(" ").trim() || r.full_name?.trim() || "Membre", avatarKey: r.avatar_key });
  }
  return map;
}

// Nom et logo du salon = ceux de l'entreprise de l'administrateur. Le nom en base est provisoire (nom Google, début de
// l'email) tant que le formulaire « Mon entreprise » n'a pas été enregistré : dans ce cas on n'en donne pas (comme pour
// l'onglet « Équipe … »), le logo peut exister seul.
async function teamIdentity(env: Env, adminId: string): Promise<{ name: string | null; logoKey: string | null }> {
  const row = await env.DB.prepare(
    `SELECT c.name, c.logo_key, c.profile_completed_at FROM users u JOIN companies c ON c.id = u.company_id WHERE u.id = ?`
  )
    .bind(adminId)
    .first<{ name: string | null; logo_key: string | null; profile_completed_at: string | null }>();
  return { name: row?.profile_completed_at != null ? (row.name?.trim() || null) : null, logoKey: row?.logo_key ?? null };
}

interface ConversationRow {
  id: string;
  kind: "team" | "direct";
  admin_id: string;
  user_a: string | null;
  user_b: string | null;
}

// La personne peut-elle lire cette conversation ? Sinon : null (le serveur répond « introuvable »).
async function authorize(env: Env, userId: string, conversationId: string): Promise<{ conversation: ConversationRow; team: Team } | null> {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(conversationId)) return null;
  const conversation = await env.DB.prepare(`SELECT id, kind, admin_id, user_a, user_b FROM conversations WHERE id = ?`).bind(conversationId).first<ConversationRow>();
  if (!conversation) return null;
  const team = await teamOf(env, userId);
  if (team.memberIds.length < 2 || team.adminId !== conversation.admin_id) return null;
  if (conversation.kind === "direct" && conversation.user_a !== userId && conversation.user_b !== userId) return null;
  return { conversation, team };
}

async function ensureTeamConversation(env: Env, adminId: string): Promise<string> {
  const find = () => env.DB.prepare(`SELECT id FROM conversations WHERE kind = 'team' AND admin_id = ?`).bind(adminId).first<{ id: string }>();
  const existing = await find();
  if (existing) return existing.id;
  await env.DB.prepare(`INSERT OR IGNORE INTO conversations (id, kind, admin_id, created_at) VALUES (?, 'team', ?, ?)`)
    .bind(crypto.randomUUID(), adminId, new Date().toISOString())
    .run();
  return (await find())!.id; // l'index unique garantit un seul salon, même si deux envois arrivent ensemble
}

async function ensureDirectConversation(env: Env, adminId: string, me: string, other: string): Promise<string> {
  const [a, b] = me < other ? [me, other] : [other, me];
  const find = () =>
    env.DB.prepare(`SELECT id FROM conversations WHERE kind = 'direct' AND admin_id = ? AND user_a = ? AND user_b = ?`).bind(adminId, a, b).first<{ id: string }>();
  const existing = await find();
  if (existing) return existing.id;
  await env.DB.prepare(`INSERT OR IGNORE INTO conversations (id, kind, admin_id, user_a, user_b, created_at) VALUES (?, 'direct', ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), adminId, a, b, new Date().toISOString())
    .run();
  return (await find())!.id;
}

interface MessageRow {
  id: string;
  sender_id: string;
  body: string | null;
  tender_id: string | null;
  created_at: string;
  deleted_at: string | null;
}

function messageView(row: MessageRow, me: string, people: Map<string, Person>) {
  const deleted = row.deleted_at !== null;
  return {
    id: row.id,
    senderId: row.sender_id,
    senderName: people.get(row.sender_id)?.name ?? "Ancien membre",
    senderAvatarKey: people.get(row.sender_id)?.avatarKey ?? null,
    mine: row.sender_id === me,
    body: deleted ? null : row.body,
    tenderId: deleted ? null : row.tender_id,
    createdAt: row.created_at,
    deleted,
  };
}

// GET /messages/conversations : le salon de l'équipe et un privé avec chaque autre membre (même sans message encore).
export async function listConversations(env: Env, auth: AuthedUser): Promise<Response> {
  const me = auth.userId;
  const team = await teamOf(env, me);
  if (team.memberIds.length < 2) return Response.json({ ok: true, hasTeam: false, conversations: [] });
  const people = await peopleOf(env, team.memberIds);

  const { results } = await env.DB.prepare(
    `SELECT c.id, c.kind, c.user_a, c.user_b,
       (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id != ? AND m.deleted_at IS NULL
          AND m.created_at > COALESCE((SELECT r.last_read_at FROM conversation_reads r WHERE r.conversation_id = c.id AND r.user_id = ?), '')) AS unread,
       (SELECT m.body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_body,
       (SELECT m.tender_id FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_tender,
       (SELECT m.sender_id FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender,
       (SELECT m.deleted_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_deleted,
       (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_at
     FROM conversations c WHERE c.admin_id = ? AND (c.kind = 'team' OR c.user_a = ? OR c.user_b = ?)`
  )
    .bind(me, me, team.adminId, me, me)
    .all<{
      id: string;
      kind: "team" | "direct";
      user_a: string | null;
      user_b: string | null;
      unread: number;
      last_body: string | null;
      last_tender: string | null;
      last_sender: string | null;
      last_deleted: string | null;
      last_at: string | null;
    }>();

  const byKey = new Map<string, (typeof results)[number]>();
  for (const r of results) byKey.set(r.kind === "team" ? "team" : r.user_a === me ? (r.user_b as string) : (r.user_a as string), r);

  const view = (key: string, kind: "team" | "direct", withUserId: string | null) => {
    const r = byKey.get(key);
    const last =
      r && r.last_at
        ? {
            at: r.last_at,
            deleted: r.last_deleted !== null,
            text: r.last_deleted !== null ? null : (r.last_body ?? "").slice(0, 140) || null,
            hasTender: r.last_deleted === null && r.last_tender !== null,
            mine: r.last_sender === me,
            senderName: people.get(r.last_sender ?? "")?.name ?? "Ancien membre",
          }
        : null;
    return {
      id: r?.id ?? null, // null = pas encore de message : la conversation est créée au premier envoi
      kind,
      withUser: withUserId ? { userId: withUserId, name: people.get(withUserId)?.name ?? "Membre", avatarKey: people.get(withUserId)?.avatarKey ?? null } : null,
      unread: r?.unread ?? 0,
      last,
    };
  };

  const items = [view("team", "team", null), ...team.memberIds.filter((id) => id !== me).map((id) => view(id, "direct", id))];
  items.sort((x, y) => {
    if (x.last && y.last) return x.last.at < y.last.at ? 1 : -1;
    if (x.last) return -1;
    if (y.last) return 1;
    return x.kind === "team" ? -1 : y.kind === "team" ? 1 : (x.withUser?.name ?? "").localeCompare(y.withUser?.name ?? "");
  });
  return Response.json({ ok: true, hasTeam: true, team: await teamIdentity(env, team.adminId), conversations: items });
}

// GET /messages/conversations/:id/messages?after=<date>|before=<date>&limit=
// Sans paramètre : les derniers messages. `after` (>=, le client écarte les doublons par identifiant) sert au rafraîchissement.
export async function listMessages(env: Env, auth: AuthedUser, conversationId: string, url: URL): Promise<Response> {
  const gate = await authorize(env, auth.userId, conversationId);
  if (!gate) return notFound();
  const after = url.searchParams.get("after");
  const before = url.searchParams.get("before");
  if ((after && !ISO_DATE.test(after)) || (before && !ISO_DATE.test(before))) return fail(400, "invalid_request", "Date invalide");
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || PAGE_DEFAULT, 1), PAGE_MAX);

  const columns = `id, sender_id, body, tender_id, created_at, deleted_at`;
  let rows: MessageRow[];
  let hasMore = false;
  if (after) {
    rows = (await env.DB.prepare(`SELECT ${columns} FROM messages WHERE conversation_id = ? AND created_at >= ? ORDER BY created_at ASC LIMIT ?`).bind(conversationId, after, limit).all<MessageRow>()).results;
  } else {
    const older = (
      await env.DB.prepare(`SELECT ${columns} FROM messages WHERE conversation_id = ? ${before ? "AND created_at < ?" : ""} ORDER BY created_at DESC LIMIT ?`)
        .bind(...(before ? [conversationId, before, limit + 1] : [conversationId, limit + 1]))
        .all<MessageRow>()
    ).results;
    hasMore = older.length > limit;
    rows = older.slice(0, limit).reverse();
  }
  const people = await peopleOf(env, gate.team.memberIds);
  return Response.json({ ok: true, messages: rows.map((r) => messageView(r, auth.userId, people)), hasMore });
}

interface SendBody {
  conversationId?: string;
  withUserId?: string;
  team?: boolean;
  body?: string;
  tenderId?: string;
}

// POST /messages/send : vers une conversation existante, vers le salon (`team: true`) ou vers un coéquipier (`withUserId`).
export async function sendMessage(env: Env, auth: AuthedUser, input: SendBody, ctx?: ExecutionContext): Promise<Response> {
  const me = auth.userId;
  const team = await teamOf(env, me);
  if (team.memberIds.length < 2) return fail(403, "no_team", "La messagerie est celle de ton équipe : invite d'abord quelqu'un dans « Équipe ».");

  const text = typeof input.body === "string" ? input.body.replace(/\u0000/g, "").trim() : "";
  const tenderId = typeof input.tenderId === "string" && input.tenderId ? input.tenderId : null;
  if (text.length > MAX_BODY) return fail(400, "too_long", `Message trop long (${MAX_BODY} caractères au maximum)`);
  if (tenderId && !TENDER_ID.test(tenderId)) return fail(400, "invalid_request", "Appel d'offres invalide");
  if (!text && !tenderId) return fail(400, "empty", "Écris un message");

  let conversationId: string;
  let recipients: string[]; // qui doit être prévenu : tout le salon sauf moi, ou l'autre bout d'un privé
  let kind: "team" | "direct";
  if (input.conversationId) {
    const gate = await authorize(env, me, input.conversationId);
    if (!gate) return notFound();
    conversationId = input.conversationId;
    kind = gate.conversation.kind;
    recipients = kind === "team" ? team.memberIds.filter((id) => id !== me) : [gate.conversation.user_a === me ? gate.conversation.user_b : gate.conversation.user_a].filter((id): id is string => !!id && team.memberIds.includes(id));
  } else if (input.team === true) {
    conversationId = await ensureTeamConversation(env, team.adminId);
    kind = "team";
    recipients = team.memberIds.filter((id) => id !== me);
  } else if (input.withUserId) {
    if (input.withUserId === me || !team.memberIds.includes(input.withUserId)) return fail(403, "not_in_team", "Cette personne n'est pas dans ton équipe");
    conversationId = await ensureDirectConversation(env, team.adminId, me, input.withUserId);
    kind = "direct";
    recipients = [input.withUserId];
  } else {
    return fail(400, "invalid_request", "Destinataire manquant");
  }

  const now = new Date();
  const recent = await env.DB.prepare(`SELECT COUNT(*) AS n FROM messages WHERE sender_id = ? AND created_at > ?`)
    .bind(me, new Date(now.getTime() - 60_000).toISOString())
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_PER_MINUTE) return fail(429, "too_many_requests", "Tu écris trop vite. Réessaie dans quelques secondes.");

  const id = crypto.randomUUID();
  const createdAt = now.toISOString();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO messages (id, conversation_id, sender_id, body, tender_id, created_at) VALUES (?, ?, ?, ?, ?, ?)`).bind(id, conversationId, me, text || null, tenderId, createdAt),
    env.DB.prepare(`UPDATE conversations SET last_message_at = ? WHERE id = ?`).bind(createdAt, conversationId),
    env.DB.prepare(
      `INSERT INTO conversation_reads (conversation_id, user_id, last_read_at) VALUES (?, ?, ?)
       ON CONFLICT(conversation_id, user_id) DO UPDATE SET last_read_at = excluded.last_read_at`
    ).bind(conversationId, me, createdAt),
  ]);

  const people = await peopleOf(env, team.memberIds);
  const alert = notifyRecipients(env, { conversationId, kind, adminId: team.adminId, senderId: me, recipients, text, hasTender: tenderId !== null, createdAt, people });
  if (ctx) ctx.waitUntil(alert);
  else await alert;
  return Response.json({
    ok: true,
    conversationId,
    message: messageView({ id, sender_id: me, body: text || null, tender_id: tenderId, created_at: createdAt, deleted_at: null }, me, people),
  });
}

// Notification sur l'appareil des destinataires (19/10/2026) : une seule alerte par conversation tant que la personne ne l'a
// pas rouverte (table chat_push_state), seulement si elle a un appareil abonné. Jamais bloquante pour l'envoi du message.
// Le message poussé n'écrit rien dans la cloche : route /push-message du worker notification.
async function notifyRecipients(
  env: Env,
  m: { conversationId: string; kind: "team" | "direct"; adminId: string; senderId: string; recipients: string[]; text: string; hasTender: boolean; createdAt: string; people: Map<string, Person> }
): Promise<void> {
  try {
    const sender = m.people.get(m.senderId);
    const senderName = sender?.name ?? "Un membre";
    const clip = (t: string) => (t.length > 120 ? `${t.slice(0, 117).trimEnd()}…` : t);
    const content = m.text ? clip(m.text) + (m.hasTender ? " (appel d'offres joint)" : "") : "a joint un appel d'offres";
    let title = senderName;
    let body = content;
    let iconKey = sender?.avatarKey ?? null;
    if (m.kind === "team") {
      const identity = await teamIdentity(env, m.adminId);
      title = identity.name ?? "Salon de l'équipe";
      body = m.text ? `${senderName.split(" ")[0]} : ${content}` : `${senderName.split(" ")[0]} ${content}`;
      iconKey = identity.logoKey ?? iconKey;
    }
    const path = m.kind === "team" ? "/app/messages/salon" : `/app/messages/membre/${m.senderId}`;
    for (const userId of m.recipients) {
      // Seulement si la personne a un appareil abonné ET n'a pas coupé « Messages d'équipe » dans Mes alertes.
      const wants = await env.DB.prepare(`SELECT 1 AS ok FROM users WHERE id = ? AND notif_messages_enabled = 1 AND EXISTS (SELECT 1 FROM push_subscriptions WHERE user_id = users.id)`).bind(userId).first();
      if (!wants) continue;
      const claimed = await env.DB.prepare(
        `INSERT INTO chat_push_state (conversation_id, user_id, last_pushed_at) VALUES (?, ?, ?)
         ON CONFLICT(conversation_id, user_id) DO UPDATE SET last_pushed_at = excluded.last_pushed_at
         WHERE COALESCE((SELECT r.last_read_at FROM conversation_reads r WHERE r.conversation_id = chat_push_state.conversation_id AND r.user_id = chat_push_state.user_id), '') >= chat_push_state.last_pushed_at`
      )
        .bind(m.conversationId, userId, m.createdAt)
        .run();
      if (!claimed.meta.changes) continue;
      await env.NOTIFICATION.fetch("https://notification/push-message", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
        body: JSON.stringify({ userId, title, body, url: path, tag: `chat-${m.conversationId}`, iconKey }),
      });
    }
  } catch (err) {
    console.log(JSON.stringify({ level: "warn", worker: "user", message: `notification de message : ${String(err)}` }));
  }
}

// POST /messages/conversations/:id/read : « j'ai tout lu jusqu'ici ».
export async function markConversationRead(env: Env, auth: AuthedUser, conversationId: string): Promise<Response> {
  const gate = await authorize(env, auth.userId, conversationId);
  if (!gate) return notFound();
  await env.DB.prepare(
    `INSERT INTO conversation_reads (conversation_id, user_id, last_read_at) VALUES (?, ?, ?)
     ON CONFLICT(conversation_id, user_id) DO UPDATE SET last_read_at = excluded.last_read_at`
  )
    .bind(conversationId, auth.userId, new Date().toISOString())
    .run();
  return Response.json({ ok: true });
}

// DELETE /messages/:id : on supprime seulement ses propres messages ; le texte et l'AO joint sont effacés, la trace « Message supprimé » reste.
export async function deleteMessage(env: Env, auth: AuthedUser, messageId: string): Promise<Response> {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(messageId)) return fail(404, "not_found", "Message introuvable");
  const result = await env.DB.prepare(`UPDATE messages SET body = NULL, tender_id = NULL, deleted_at = ? WHERE id = ? AND sender_id = ? AND deleted_at IS NULL`)
    .bind(new Date().toISOString(), messageId, auth.userId)
    .run();
  if (!result.meta.changes) return fail(404, "not_found", "Message introuvable");
  return Response.json({ ok: true });
}

// GET /messages/unread : total des messages non lus (pastille du menu).
export async function unreadCount(env: Env, auth: AuthedUser): Promise<Response> {
  const me = auth.userId;
  const team = await teamOf(env, me);
  if (team.memberIds.length < 2) return Response.json({ ok: true, unread: 0 });
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE c.admin_id = ? AND (c.kind = 'team' OR c.user_a = ? OR c.user_b = ?)
       AND m.sender_id != ? AND m.deleted_at IS NULL
       AND m.created_at > COALESCE((SELECT r.last_read_at FROM conversation_reads r WHERE r.conversation_id = c.id AND r.user_id = ?), '')`
  )
    .bind(team.adminId, me, me, me, me)
    .first<{ n: number }>();
  return Response.json({ ok: true, unread: row?.n ?? 0 });
}
