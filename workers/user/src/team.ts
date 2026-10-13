import type { AuthedUser, Env } from "./types";

// Partage de forfait en équipe (13/10/2026, décisions de Kevin ; modèle de données dans migrations/078-teams.sql).
//
// Principe : users.plan est toujours LA valeur lue partout, mais elle est calculée = le meilleur entre
//   own_plan  (abonnement personnel, posé par payment) et
//   seat_plan (forfait reçu de l'admin de l'équipe, NULL si la personne n'est membre d'aucune équipe).
// Un membre rejoint l'entreprise (companies) de l'admin ; s'il part, il repart avec une fiche entreprise vide.

export type Plan = "free" | "pro" | "entreprise";

// Nombre de places, admin compris : Pro = l'admin + 1 invité, Entreprise = l'admin + 3.
export const SEATS: Record<Plan, number> = { free: 0, pro: 2, entreprise: 4 };
const RANK: Record<Plan, number> = { free: 0, pro: 1, entreprise: 2 };
const PLAN_LABEL: Record<Plan, string> = { free: "Free", pro: "Pro", entreprise: "Entreprise" };

const INVITE_TTL_DAYS = 7;
const MAX_INVITES_PER_DAY = 10;

function asPlan(value: unknown): Plan {
  return value === "pro" || value === "entreprise" ? value : "free";
}

export function bestPlan(own: Plan, seat: Plan | null): Plan {
  return seat && RANK[seat] > RANK[own] ? seat : own;
}

function fail(status: number, code: string, message: string): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function displayName(row: { first_name: string | null; last_name: string | null; full_name: string | null; email: string }): string {
  const name = [row.first_name, row.last_name].filter(Boolean).join(" ").trim() || row.full_name?.trim();
  return name || row.email;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  return `${local.slice(0, 1)}${"•".repeat(Math.max(local.length - 1, 1))}@${domain}`;
}

// Recalcule users.plan à partir de own_plan et seat_plan. Seule fonction qui écrit users.plan.
// Au passage à Pro, le formulaire de profil a pu enregistrer tous les choix dans alert_sectors / alert_regions (sans
// limite en Free) : on n'active que 3 secteurs et 2 régions — les premiers choisis ; le profil garde tout.
export async function recomputePlan(env: Env, userId: string): Promise<Plan | null> {
  const row = await env.DB.prepare(`SELECT plan, own_plan, seat_plan FROM users WHERE id = ?`)
    .bind(userId)
    .first<{ plan: string; own_plan: string; seat_plan: string | null }>();
  if (!row) return null;

  const next = bestPlan(asPlan(row.own_plan), row.seat_plan ? asPlan(row.seat_plan) : null);
  if (next !== row.plan) {
    await env.DB.prepare(`UPDATE users SET plan = ?, updated_at = datetime('now') WHERE id = ?`).bind(next, userId).run();
  }
  if (next === "pro") {
    await env.DB.batch([
      env.DB.prepare(
        `DELETE FROM alert_sectors WHERE user_id = ? AND rowid NOT IN
           (SELECT rowid FROM alert_sectors WHERE user_id = ? ORDER BY rowid LIMIT 3)`
      ).bind(userId, userId),
      env.DB.prepare(
        `DELETE FROM alert_regions WHERE user_id = ? AND rowid NOT IN
           (SELECT rowid FROM alert_regions WHERE user_id = ? ORDER BY rowid LIMIT 2)`
      ).bind(userId, userId),
    ]);
  }
  return next;
}

// Un membre quitte l'équipe (départ, retrait par l'admin, ou place en trop après un changement de forfait) :
// il repart avec une fiche entreprise vide, comme à l'inscription, et perd le forfait de l'équipe.
async function removeMember(env: Env, userId: string): Promise<void> {
  const user = await env.DB.prepare(`SELECT email FROM users WHERE id = ?`).bind(userId).first<{ email: string }>();
  if (!user) {
    await env.DB.prepare(`DELETE FROM team_members WHERE user_id = ?`).bind(userId).run();
    return;
  }
  const companyId = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO companies (id, name) VALUES (?, ?)`).bind(companyId, user.email.split("@")[0]),
    env.DB.prepare(`UPDATE users SET company_id = ?, seat_plan = NULL, updated_at = datetime('now') WHERE id = ?`).bind(companyId, userId),
    env.DB.prepare(`DELETE FROM team_members WHERE user_id = ?`).bind(userId),
  ]);
  await recomputePlan(env, userId);
}

// Remet l'équipe d'un admin en cohérence avec SON forfait personnel. Idempotente, appelée après chaque changement
// (paiement, expiration, arrivée ou départ d'un membre) :
//  - admin en Free (abonnement expiré) : les membres restent dans l'équipe mais perdent le forfait ; s'il se
//    réabonne, ils le retrouvent ;
//  - admin Pro/Entreprise : les membres reçoivent son forfait ; au-delà des places du forfait, les derniers arrivés
//    sont retirés (cas Entreprise -> Pro avec trop de membres, ou deux acceptations simultanées).
export async function syncTeam(env: Env, adminId: string): Promise<void> {
  const admin = await env.DB.prepare(`SELECT own_plan FROM users WHERE id = ?`).bind(adminId).first<{ own_plan: string }>();
  if (!admin) return;
  const plan = asPlan(admin.own_plan);

  const { results: members } = await env.DB.prepare(`SELECT user_id FROM team_members WHERE admin_id = ? ORDER BY joined_at, user_id`)
    .bind(adminId)
    .all<{ user_id: string }>();
  if (members.length === 0) return;

  const capacity = Math.max(SEATS[plan] - 1, 0);
  const kept = plan === "free" ? members : members.slice(0, capacity);
  const excess = plan === "free" ? [] : members.slice(capacity);

  for (const m of excess) await removeMember(env, m.user_id);
  for (const m of kept) {
    await env.DB.prepare(`UPDATE users SET seat_plan = ? WHERE id = ?`).bind(plan === "free" ? null : plan, m.user_id).run();
    await recomputePlan(env, m.user_id);
  }
}

interface UserRow {
  id: string;
  email: string;
  company_id: string;
  own_plan: string;
  plan: string;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
}

const USER_COLUMNS = `id, email, company_id, own_plan, plan, first_name, last_name, full_name`;

async function loadUser(env: Env, userId: string): Promise<UserRow | null> {
  return env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`).bind(userId).first<UserRow>();
}

async function membershipOf(env: Env, userId: string): Promise<{ admin_id: string; joined_at: string } | null> {
  return env.DB.prepare(`SELECT admin_id, joined_at FROM team_members WHERE user_id = ?`).bind(userId).first();
}

async function countTeam(env: Env, adminId: string): Promise<{ members: number; pending: number }> {
  const row = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM team_members WHERE admin_id = ?) AS members,
            (SELECT COUNT(*) FROM team_invites WHERE admin_id = ? AND status = 'pending' AND expires_at > ?) AS pending`
  )
    .bind(adminId, adminId, new Date().toISOString())
    .first<{ members: number; pending: number }>();
  return { members: row?.members ?? 0, pending: row?.pending ?? 0 };
}

// Les écritures sur l'entreprise passent par l'identifiant LU EN BASE, pas par celui du jeton de connexion (valable
// 15 min) : un membre fraîchement retiré ne doit pas continuer à modifier l'entreprise de l'ancienne équipe. Les
// membres lisent l'entreprise de l'équipe mais ne la modifient pas : seul l'admin le peut.
export async function liveCompany(env: Env, auth: AuthedUser): Promise<{ auth: AuthedUser; isMember: boolean }> {
  const row = await env.DB.prepare(
    `SELECT u.company_id, (SELECT COUNT(*) FROM team_members t WHERE t.user_id = u.id) AS member FROM users u WHERE u.id = ?`
  )
    .bind(auth.userId)
    .first<{ company_id: string; member: number }>();
  if (!row) return { auth, isMember: false };
  return { auth: { ...auth, companyId: row.company_id }, isMember: row.member > 0 };
}

// GET /team : la situation de la personne connectée.
export async function getTeam(env: Env, auth: AuthedUser): Promise<Response> {
  const me = await loadUser(env, auth.userId);
  if (!me) return fail(404, "not_found", "Compte introuvable");
  const now = new Date().toISOString();

  const membership = await membershipOf(env, me.id);
  if (membership) {
    const admin = await loadUser(env, membership.admin_id);
    return Response.json({
      ok: true,
      team: {
        role: "member",
        plan: me.plan,
        admin: admin ? { name: displayName(admin), email: admin.email } : null,
        joinedAt: membership.joined_at,
      },
    });
  }

  const ownPlan = asPlan(me.own_plan);
  const [{ results: members }, { results: invites }] = await Promise.all([
    env.DB.prepare(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.full_name, t.joined_at FROM team_members t JOIN users u ON u.id = t.user_id
       WHERE t.admin_id = ? ORDER BY t.joined_at`
    )
      .bind(me.id)
      .all<UserRow & { joined_at: string }>(),
    env.DB.prepare(
      `SELECT id, email, created_at, expires_at FROM team_invites WHERE admin_id = ? AND status = 'pending' AND expires_at > ? ORDER BY created_at DESC`
    )
      .bind(me.id, now)
      .all<{ id: string; email: string; created_at: string; expires_at: string }>(),
  ]);

  const seats = SEATS[ownPlan];
  return Response.json({
    ok: true,
    team: {
      role: ownPlan === "free" && members.length === 0 ? "none" : "admin",
      plan: me.plan,
      ownPlan,
      seats: { max: seats, used: (seats > 0 ? 1 : 0) + members.length + invites.length },
      // Admin repassé en Free alors qu'il a encore des membres : ils sont conservés mais sans forfait.
      suspended: ownPlan === "free" && members.length > 0,
      members: members.map((m) => ({ userId: m.id, name: displayName(m), email: m.email, joinedAt: m.joined_at })),
      invites: invites.map((i) => ({ id: i.id, email: i.email, createdAt: i.created_at, expiresAt: i.expires_at })),
    },
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// POST /team/invite : l'admin invite une adresse email.
export async function inviteMember(env: Env, auth: AuthedUser, body: { email?: string }): Promise<Response> {
  const me = await loadUser(env, auth.userId);
  if (!me) return fail(404, "not_found", "Compte introuvable");
  if (await membershipOf(env, me.id)) return fail(403, "member_cannot_invite", "Seul l'administrateur de l'équipe peut inviter");

  const plan = asPlan(me.own_plan);
  if (plan === "free") return fail(403, "plan_required", "Pour inviter quelqu'un, il faut le forfait Pro ou Entreprise");

  const email = (body.email ?? "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return fail(400, "invalid_email", "Adresse email invalide");
  if (email === me.email) return fail(400, "self_invite", "Tu es déjà dans ton équipe");

  const { members, pending } = await countTeam(env, me.id);
  const existingPending = await env.DB.prepare(`SELECT id FROM team_invites WHERE admin_id = ? AND email = ? AND status = 'pending'`)
    .bind(me.id, email)
    .first<{ id: string }>();
  // Renvoyer une invitation déjà en attente remplace l'ancienne : elle ne prend pas de place en plus.
  const taken = 1 + members + pending - (existingPending ? 1 : 0);
  if (taken >= SEATS[plan]) {
    return fail(409, "team_full", `Ton forfait ${PLAN_LABEL[plan]} compte ${SEATS[plan]} places (toi compris) : elles sont toutes prises.`);
  }

  const target = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first<{ id: string }>();
  if (target) {
    const targetMembership = await membershipOf(env, target.id);
    if (targetMembership?.admin_id === me.id) return fail(409, "already_member", "Cette personne est déjà dans ton équipe");
    if (targetMembership) return fail(409, "already_in_team", "Cette personne fait déjà partie d'une autre équipe");
    const theirs = await countTeam(env, target.id);
    if (theirs.members + theirs.pending > 0) return fail(409, "has_own_team", "Cette personne gère déjà sa propre équipe");
  }

  const sentToday = await env.DB.prepare(`SELECT COUNT(*) AS n FROM team_invites WHERE admin_id = ? AND created_at >= datetime('now', '-1 day')`)
    .bind(me.id)
    .first<{ n: number }>();
  if ((sentToday?.n ?? 0) >= MAX_INVITES_PER_DAY) return fail(429, "too_many_invites", "Trop d'invitations aujourd'hui, réessaie demain");

  const token = randomToken();
  const inviteId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 3600 * 1000).toISOString();
  const company = await env.DB.prepare(`SELECT name FROM companies WHERE id = ?`).bind(me.company_id).first<{ name: string }>();

  await env.DB.batch([
    env.DB.prepare(`UPDATE team_invites SET status = 'revoked' WHERE admin_id = ? AND email = ? AND status = 'pending'`).bind(me.id, email),
    env.DB.prepare(`INSERT INTO team_invites (id, admin_id, email, token_hash, expires_at) VALUES (?, ?, ?, ?, ?)`).bind(
      inviteId,
      me.id,
      email,
      await sha256Hex(token),
      expiresAt
    ),
  ]);

  const sent = await env.NOTIFICATION.fetch("https://notification/send-team-invite", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      token,
      adminName: displayName(me),
      companyName: company?.name ?? "son entreprise",
      planLabel: PLAN_LABEL[plan],
      expiresAt,
      targetUserId: target?.id ?? null,
    }),
  }).catch(() => null);
  if (!sent || !sent.ok) {
    await env.DB.prepare(`UPDATE team_invites SET status = 'revoked' WHERE id = ?`).bind(inviteId).run();
    return fail(502, "email_failed", "L'email d'invitation n'a pas pu partir. Réessaie dans un instant.");
  }
  return getTeam(env, auth);
}

// POST /team/invite/revoke : l'admin annule une invitation en attente.
export async function revokeInvite(env: Env, auth: AuthedUser, body: { id?: string }): Promise<Response> {
  if (!body.id) return fail(400, "bad_request", "id requis");
  await env.DB.prepare(`UPDATE team_invites SET status = 'revoked' WHERE id = ? AND admin_id = ? AND status = 'pending'`).bind(body.id, auth.userId).run();
  return getTeam(env, auth);
}

// POST /team/remove : l'admin retire un membre.
export async function removeTeamMember(env: Env, auth: AuthedUser, body: { userId?: string }): Promise<Response> {
  if (!body.userId) return fail(400, "bad_request", "userId requis");
  const row = await env.DB.prepare(`SELECT 1 AS ok FROM team_members WHERE user_id = ? AND admin_id = ?`).bind(body.userId, auth.userId).first();
  if (!row) return fail(404, "not_found", "Cette personne n'est pas dans ton équipe");
  await removeMember(env, body.userId);
  return getTeam(env, auth);
}

// POST /team/leave : un membre quitte l'équipe.
export async function leaveTeam(env: Env, auth: AuthedUser): Promise<Response> {
  if (!(await membershipOf(env, auth.userId))) return fail(404, "not_found", "Tu n'es membre d'aucune équipe");
  await removeMember(env, auth.userId);
  return Response.json({ ok: true });
}

interface InviteRow {
  id: string;
  admin_id: string;
  email: string;
  status: string;
  expires_at: string;
}

async function findInvite(env: Env, token: string): Promise<InviteRow | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  return env.DB.prepare(`SELECT id, admin_id, email, status, expires_at FROM team_invites WHERE token_hash = ?`)
    .bind(await sha256Hex(token))
    .first<InviteRow>();
}

// GET /team/invitation?token= : aperçu public pour la page du lien (avant même la connexion). Le jeton du lien fait
// office de preuve ; on n'affiche l'adresse invitée que masquée.
export async function previewInvitation(env: Env, token: string): Promise<Response> {
  const invite = await findInvite(env, token);
  if (!invite) return fail(404, "invalid_invitation", "Cette invitation n'existe pas ou n'est plus valable.");
  if (invite.status !== "pending") return fail(410, "invitation_closed", invite.status === "accepted" ? "Cette invitation a déjà été acceptée." : "Cette invitation a été annulée.");
  if (invite.expires_at <= new Date().toISOString()) return fail(410, "invitation_expired", "Cette invitation a expiré. Demande à l'administrateur de t'en envoyer une nouvelle.");

  const admin = await loadUser(env, invite.admin_id);
  if (!admin) return fail(404, "invalid_invitation", "Cette invitation n'est plus valable.");
  const company = await env.DB.prepare(`SELECT name FROM companies WHERE id = ?`).bind(admin.company_id).first<{ name: string }>();
  return Response.json({
    ok: true,
    invitation: {
      email: invite.email,
      emailMasked: maskEmail(invite.email),
      adminName: displayName(admin),
      companyName: company?.name ?? null,
      plan: asPlan(admin.own_plan),
      planLabel: PLAN_LABEL[asPlan(admin.own_plan)],
      expiresAt: invite.expires_at,
    },
  });
}

// POST /team/accept : la personne connectée accepte l'invitation. Elle doit porter l'adresse invitée.
export async function acceptInvitation(env: Env, auth: AuthedUser, body: { token?: string }): Promise<Response> {
  const invite = body.token ? await findInvite(env, body.token) : null;
  if (!invite) return fail(404, "invalid_invitation", "Cette invitation n'existe pas ou n'est plus valable.");
  if (invite.status !== "pending") return fail(410, "invitation_closed", "Cette invitation n'est plus valable.");
  if (invite.expires_at <= new Date().toISOString()) return fail(410, "invitation_expired", "Cette invitation a expiré.");

  const me = await loadUser(env, auth.userId);
  if (!me) return fail(404, "not_found", "Compte introuvable");
  if (me.email !== invite.email) {
    return fail(403, "wrong_account", `Cette invitation est destinée à ${maskEmail(invite.email)}. Connecte-toi avec cette adresse.`);
  }
  if (me.id === invite.admin_id) return fail(400, "self_invite", "Tu es déjà dans ton équipe");
  if (await membershipOf(env, me.id)) return fail(409, "already_in_team", "Tu fais déjà partie d'une équipe. Quitte-la d'abord pour en rejoindre une autre.");
  const mine = await countTeam(env, me.id);
  if (mine.members + mine.pending > 0) return fail(409, "has_own_team", "Tu gères déjà ta propre équipe : tu ne peux pas en rejoindre une autre.");

  const admin = await loadUser(env, invite.admin_id);
  if (!admin) return fail(404, "invalid_invitation", "Cette invitation n'est plus valable.");
  const adminPlan = asPlan(admin.own_plan);
  if (adminPlan === "free") return fail(409, "admin_plan_inactive", "L'abonnement de l'administrateur n'est plus actif. Demande-lui de se réabonner.");
  const { members } = await countTeam(env, admin.id);
  if (members >= SEATS[adminPlan] - 1) return fail(409, "team_full", "L'équipe est complète.");

  const oldCompanyId = me.company_id;
  await env.DB.batch([
    env.DB.prepare(`UPDATE users SET company_id = ?, updated_at = datetime('now') WHERE id = ?`).bind(admin.company_id, me.id),
    env.DB.prepare(`INSERT INTO team_members (user_id, admin_id) VALUES (?, ?)`).bind(me.id, admin.id),
    env.DB.prepare(`UPDATE team_invites SET status = 'accepted', accepted_by = ?, accepted_at = datetime('now') WHERE id = ?`).bind(me.id, invite.id),
    // L'ancienne fiche entreprise n'est supprimée que si elle est encore vide et sans autre utilisateur.
    env.DB.prepare(
      `DELETE FROM companies WHERE id = ? AND profile_completed_at IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE company_id = ?)`
    ).bind(oldCompanyId, oldCompanyId),
  ]);
  // Donne le forfait au nouveau membre — et retire les derniers arrivés si deux acceptations ont eu lieu en même temps.
  await syncTeam(env, admin.id);

  const stillMember = await membershipOf(env, me.id);
  if (!stillMember) return fail(409, "team_full", "L'équipe est complète.");
  const after = await loadUser(env, me.id);
  return Response.json({ ok: true, plan: after?.plan ?? "free", companyId: after?.company_id ?? admin.company_id });
}
