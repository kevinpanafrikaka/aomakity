import { fail, ok } from "./http";
import type { Env, OrgRow } from "./types";

// Crédits de publication (décisions de Kevin du 25/12/2026).
// - 1 crédit = 15 jours de publication, comptés de la publication à la date limite : 15/30/45/60 jours = 1/2/3/4 crédits.
// - Report de la date limite : on paie la différence entre les crédits de la nouvelle durée et ceux déjà payés.
// - Un seul solde par organisation, valable jusqu'à une seule date : dernier achat + 1 an (chaque achat prolonge tout).
// - Pas de remboursement (annulation comprise). Seule exception : une publication qui échoue chez nous (« refund »).
// Les achats passent par le worker payment (Chariow), qui appelle creditOrg() une fois le paiement confirmé.

export const CREDIT_DAYS = 15;
export const MAX_PUBLICATION_DAYS = 60; // 4 crédits au plus pour un AO (tranches décidées par Kevin : 15 à 60 jours)
const DAY_MS = 24 * 3600 * 1000;

// « AAAA-MM-JJ HH:MM » (date limite, heure de Conakry = UTC) ou « AAAA-MM-JJ HH:MM:SS » (datetime() de SQLite) → ms.
export function toMs(value: string): number {
  const [date, time = "00:00"] = value.split(" ");
  return Date.parse(`${date}T${time.length === 5 ? `${time}:00` : time}Z`);
}

// Nombre de jours de publication, compté en jours de calendrier (heure de Conakry = UTC) : publié le 1er avec une date
// limite le 31, c'est 30 jours, quelle que soit l'heure (sinon « 30 jours » choisi à 10 h avec une limite à 23 h 59
// coûterait un crédit de plus). Au moins 1 jour.
export function publicationDays(fromMs: number, deadline: string): number {
  const fromDay = Math.floor(fromMs / DAY_MS);
  const deadlineDay = Math.floor(toMs(deadline.slice(0, 10)) / DAY_MS);
  return Math.max(1, deadlineDay - fromDay);
}
export function creditsForDays(days: number): number {
  return Math.max(1, Math.ceil(days / CREDIT_DAYS));
}

// Solde utilisable : 0 si la date d'expiration est passée (le cron remet ensuite le solde à zéro dans la base).
export function usableCredits(org: Pick<OrgRow, "credits" | "credits_expire_at">, now = Date.now()): number {
  if (!org.credits_expire_at || toMs(org.credits_expire_at) <= now) return 0;
  return org.credits;
}

function ledger(env: Env, orgId: string, delta: number, reason: string, extra: { orderId?: string; tenderId?: string; note?: string } = {}) {
  return env.DB.prepare(
    `INSERT INTO issuer_credit_ledger (id, org_id, delta, reason, order_id, tender_id, note) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(crypto.randomUUID(), orgId, delta, reason, extra.orderId ?? null, extra.tenderId ?? null, extra.note ?? null);
}

// Débit atomique : ne passe que si le solde suffit ET n'a pas expiré. Le débit et sa ligne de journal partent dans le même
// lot (transaction D1) ; la ligne de journal n'est écrite que si le débit a eu lieu (condition sur changes()).
export async function debit(env: Env, orgId: string, credits: number, reason: "publish" | "extend", tenderId: string): Promise<boolean> {
  const update = await env.DB.prepare(
    `UPDATE issuer_orgs SET credits = credits - ?, updated_at = datetime('now')
     WHERE id = ? AND credits >= ? AND credits_expire_at IS NOT NULL AND credits_expire_at > datetime('now')`
  )
    .bind(credits, orgId, credits)
    .run();
  if (!update.meta.changes) return false;
  await ledger(env, orgId, -credits, reason, { tenderId }).run();
  return true;
}

// Remboursement technique (publication ratée de notre côté) : on rend les crédits sans toucher à la date d'expiration.
export async function refund(env: Env, orgId: string, credits: number, tenderId: string, note: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(`UPDATE issuer_orgs SET credits = credits + ?, updated_at = datetime('now') WHERE id = ?`).bind(credits, orgId),
    ledger(env, orgId, credits, "refund", { tenderId, note }),
  ]);
}

// Crédit après un achat payé (appelé par le worker payment). Idempotent : un même orderId ne crédite qu'une fois, même si
// payment rappelle après une coupure. Les deux requêtes partent dans un seul lot (transaction) : l'UPDATE ne s'applique que
// si la commande n'est pas déjà au journal, puis l'INSERT OR IGNORE l'y inscrit.
// Avant d'ajouter, un solde déjà expiré est remis à zéro (on ne ressuscite pas des crédits expirés).
export async function creditOrg(env: Env, orgId: string, orderId: string, credits: number): Promise<"credited" | "already" | "no_org"> {
  const org = await env.DB.prepare(`SELECT id FROM issuer_orgs WHERE id = ?`).bind(orgId).first<{ id: string }>();
  if (!org) return "no_org";
  await expireOrg(env, orgId);
  const results = await env.DB.batch([
    env.DB.prepare(
      `UPDATE issuer_orgs SET credits = credits + ?, credits_expire_at = datetime('now', '+1 year'), credits_reminded = NULL,
              updated_at = datetime('now')
       WHERE id = ? AND NOT EXISTS (SELECT 1 FROM issuer_credit_ledger WHERE order_id = ?)`
    ).bind(credits, orgId, orderId),
    env.DB.prepare(
      `INSERT OR IGNORE INTO issuer_credit_ledger (id, org_id, delta, reason, order_id) VALUES (?, ?, ?, 'purchase', ?)`
    ).bind(crypto.randomUUID(), orgId, credits, orderId),
  ]);
  return results[0]?.meta.changes ? "credited" : "already";
}

// Remet à zéro un solde expiré (ligne « expire » au journal). Sans effet si rien n'a expiré.
export async function expireOrg(env: Env, orgId: string): Promise<void> {
  const org = await env.DB.prepare(
    `SELECT credits FROM issuer_orgs WHERE id = ? AND credits > 0 AND credits_expire_at IS NOT NULL AND credits_expire_at <= datetime('now')`
  )
    .bind(orgId)
    .first<{ credits: number }>();
  if (!org) return;
  const update = await env.DB.prepare(
    `UPDATE issuer_orgs SET credits = 0, updated_at = datetime('now') WHERE id = ? AND credits = ? AND credits_expire_at <= datetime('now')`
  )
    .bind(orgId, org.credits)
    .run();
  if (update.meta.changes) await ledger(env, orgId, -org.credits, "expire").run();
}

// Cron quotidien : expire les soldes échus.
export async function expireAll(env: Env): Promise<number> {
  const { results } = await env.DB.prepare(
    `SELECT id FROM issuer_orgs WHERE credits > 0 AND credits_expire_at IS NOT NULL AND credits_expire_at <= datetime('now') LIMIT 500`
  ).all<{ id: string }>();
  for (const { id } of results) await expireOrg(env, id);
  return results.length;
}

// Rappels avant expiration (30 puis 7 jours). Renvoie les organisations à prévenir et note le rappel comme envoyé ;
// c'est le worker payment qui envoie (il a le secret du worker notification). Un rappel au plus par palier.
export async function remindersDue(env: Env): Promise<{ orgId: string; userId: string; orgName: string; credits: number; expiresAt: string; stage: "30" | "7" }[]> {
  const { results } = await env.DB.prepare(
    `SELECT id, name, created_by, credits, credits_expire_at, credits_reminded FROM issuer_orgs
     WHERE credits > 0 AND credits_expire_at > datetime('now') AND credits_expire_at <= datetime('now', '+30 days')
       AND (credits_reminded IS NULL OR (credits_reminded = '30' AND credits_expire_at <= datetime('now', '+7 days')))
     LIMIT 200`
  ).all<{ id: string; name: string; created_by: string; credits: number; credits_expire_at: string; credits_reminded: string | null }>();
  const due = [];
  for (const row of results) {
    const stage: "30" | "7" = toMs(row.credits_expire_at) - Date.now() <= 7 * DAY_MS ? "7" : "30";
    const mark = await env.DB.prepare(`UPDATE issuer_orgs SET credits_reminded = ? WHERE id = ? AND credits_reminded IS ?`)
      .bind(stage, row.id, row.credits_reminded)
      .run();
    if (mark.meta.changes) {
      due.push({ orgId: row.id, userId: row.created_by, orgName: row.name, credits: row.credits, expiresAt: row.credits_expire_at, stage });
    }
  }
  return due;
}

// GET /issuer/credits : solde, date d'expiration et derniers mouvements.
export async function getCredits(env: Env, org: OrgRow): Promise<Response> {
  await expireOrg(env, org.id);
  const fresh = (await env.DB.prepare(`SELECT credits, credits_expire_at FROM issuer_orgs WHERE id = ?`).bind(org.id).first<{ credits: number; credits_expire_at: string | null }>())!;
  const { results } = await env.DB.prepare(
    `SELECT l.delta, l.reason, l.tender_id, l.created_at, t.title FROM issuer_credit_ledger l
     LEFT JOIN issuer_tenders t ON t.id = l.tender_id
     WHERE l.org_id = ? ORDER BY l.created_at DESC LIMIT 50`
  )
    .bind(org.id)
    .all<{ delta: number; reason: string; tender_id: string | null; created_at: string; title: string | null }>();
  return ok({
    credits: usableCredits({ credits: fresh.credits, credits_expire_at: fresh.credits_expire_at }),
    expiresAt: fresh.credits > 0 ? fresh.credits_expire_at : null,
    creditDays: CREDIT_DAYS,
    maxPublicationDays: MAX_PUBLICATION_DAYS,
    history: results.map((r) => ({ delta: r.delta, reason: r.reason, tenderId: r.tender_id, tenderTitle: r.title, at: r.created_at })),
  });
}

// Devis : crédits nécessaires pour publier maintenant (ou reporter) avec cette date limite.
export function quote(publishedAtMs: number, deadline: string, alreadyPaid: number) {
  const days = publicationDays(publishedAtMs, deadline);
  const total = creditsForDays(days);
  return { days, total, toPay: Math.max(0, total - alreadyPaid), tooLong: days > MAX_PUBLICATION_DAYS };
}

export function notEnough(needed: number, have: number): Response {
  return fail(402, "not_enough_credits", `Il te manque ${needed - have} crédit${needed - have > 1 ? "s" : ""} pour cette publication.`, { needed, have });
}

export function tooLong(): Response {
  return fail(400, "too_long", `Une publication dure ${MAX_PUBLICATION_DAYS} jours au plus (${MAX_PUBLICATION_DAYS / CREDIT_DAYS} crédits).`, {
    maxDays: MAX_PUBLICATION_DAYS,
  });
}
