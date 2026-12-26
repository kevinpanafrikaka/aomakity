import type { Env, Tender } from "./types";
import { sendEmail } from "./channels/email";
import { dailyReportMessage } from "./report-email";
import { unsubscribeUrl } from "./unsubscribe";
import { pushToUser } from "./push";

// Un rapport ne couvre que les AO arrivés récemment et encore ouverts, au plus DIGEST_MAX_TENDERS : sans cette
// borne, le premier rapport d'un nouvel abonné aurait déversé tout l'arriéré (et dépassé la limite de 100 paramètres
// d'une requête D1 dans la vérification notifications_sent ci-dessous). 30/09/2026.
const DIGEST_WINDOW_DAYS = 2;
const DIGEST_MAX_TENDERS = 40;

interface DigestUser {
  id: string;
  email: string;
  first_name: string | null;
  plan: "pro" | "entreprise";
  digest_enabled: number; // rapport par email
  notif_report_enabled: number; // rapport dans la cloche de l'application
}

// Tourne toutes les heures (voir wrangler.toml) — traite Pro ET Entreprise dont digest_hour
// correspond à l'heure UTC courante (décision du 27/09/2026 : Entreprise cumule ce rapport
// groupé ET les alertes instantanées existantes, voir handle-new-tender.ts). Guinée = UTC+0
// toute l'année, digest_hour est donc directement comparable à l'heure UTC sans conversion
// (voir migrations/008-pro-digest.sql).
// Zone couverte par forfait (décision de Kevin du 26/12/2026) : Nakry (« pro ») = seulement les AO situés à
// Conakry, quelles que soient les régions enregistrées ; Nimba (« entreprise ») = régions choisies (toutes si aucune),
// plus les AO nationaux, internationaux et ceux dont le lieu est inconnu. Même règle dans match.ts.
function regionClause(plan: "pro" | "entreprise", regions: string[]): { sql: string; params: string[] } {
  if (plan === "pro") return { sql: "region = 'Conakry'", params: [] };
  if (regions.length === 0) return { sql: "1 = 1", params: [] };
  return {
    sql: `(region IS NULL OR region IN ('National', 'International') OR region IN (${regions.map(() => "?").join(",")}))`,
    params: regions,
  };
}

export async function runDailyDigest(env: Env, hour: number): Promise<void> {
  const { results: users } = await env.DB_USERS.prepare(
    `SELECT id, email, first_name, plan, digest_enabled, notif_report_enabled FROM users
     WHERE plan IN ('pro', 'entreprise') AND email_verified = 1 AND (digest_enabled = 1 OR notif_report_enabled = 1) AND digest_hour = ?`
  )
    .bind(hour)
    .all<DigestUser>();

  for (const user of users) {
    await sendDigestToUser(env, user);
  }
}

async function sendDigestToUser(env: Env, user: DigestUser): Promise<void> {
  const [sectorsRes, regionsRes] = await Promise.all([
    env.DB_USERS.prepare(`SELECT sector FROM alert_sectors WHERE user_id = ?`).bind(user.id).all<{ sector: string }>(),
    env.DB_USERS.prepare(`SELECT region FROM alert_regions WHERE user_id = ?`).bind(user.id).all<{ region: string }>(),
  ]);
  const sectors = sectorsRes.results.map((r) => r.sector);
  const regions = regionsRes.results.map((r) => r.region);
  if (sectors.length === 0) return;

  // db-tenders est une base D1 distincte de db-users : pas de JOIN possible, on filtre ici
  // puis on recoupe avec notifications_sent (db-users) côté application.
  const sectorPlaceholders = sectors.map(() => "?").join(",");
  const zone = regionClause(user.plan, regions);
  const { results: candidates } = await env.DB_TENDERS.prepare(
    `SELECT id, title, display_title, summary, buyer, region, sector, procurement_type, deadline_at, source_url,
       (pdf_url IS NOT NULL OR image_keys IS NOT NULL) AS has_file FROM tenders
     WHERE status = 'active' AND sector IN (${sectorPlaceholders})
       AND ${zone.sql}
       AND created_at >= datetime('now', '-${DIGEST_WINDOW_DAYS} days')
       AND ((deadline_at IS NULL AND (published_at IS NULL OR date(published_at) >= date('now', '-90 days'))) OR date(deadline_at) >= date('now'))
     ORDER BY published_at DESC LIMIT ${DIGEST_MAX_TENDERS}`
  )
    .bind(...sectors, ...zone.params)
    .all<Tender>();

  if (candidates.length === 0) return;

  const marks = candidates.map(() => "?").join(",");
  const [emailSent, appSent] = await Promise.all([
    env.DB_USERS.prepare(`SELECT tender_id FROM notifications_sent WHERE user_id = ? AND channel = 'email' AND kind = 'digest' AND tender_id IN (${marks})`)
      .bind(user.id, ...candidates.map((t) => t.id))
      .all<{ tender_id: string }>(),
    env.DB_USERS.prepare(`SELECT tender_id FROM app_reported WHERE user_id = ? AND tender_id IN (${marks})`)
      .bind(user.id, ...candidates.map((t) => t.id))
      .all<{ tender_id: string }>(),
  ]);
  const emailIds = new Set(emailSent.results.map((r) => r.tender_id));
  const appIds = new Set(appSent.results.map((r) => r.tender_id));
  const tenders = user.digest_enabled ? candidates.filter((t) => !emailIds.has(t.id)) : [];
  const appTenders = user.notif_report_enabled ? candidates.filter((t) => !appIds.has(t.id)) : [];

  // Rapport dans la cloche : mêmes AO et mêmes secteurs/régions (écran /alertes) que l'email, un seul message par jour.
  if (appTenders.length > 0) await writeAppReport(env, user.id, appTenders);
  if (tenders.length === 0) return;

  // Nouveau format du rapport quotidien (30/09/2026) : urgences d'abord, résumés courts avec « Voir plus », désabonnement en un clic.
  const appUrl = env.FRONTEND_URL ?? "https://app.aomakity.com";
  const unsub = await unsubscribeUrl(env, appUrl, user.id, "digest");
  const { subject, emailBody } = dailyReportMessage({
    firstName: user.first_name?.trim().split(/\s+/)[0] || null,
    appUrl,
    apiUrl: env.API_URL ?? "https://api.aomakity.com",
    unsubscribeUrl: unsub,
    sectors,
    regions,
    plan: user.plan,
    tenders: tenders.map((t) => ({
      id: t.id,
      title: t.display_title || t.title,
      summary: t.summary,
      buyer: t.buyer,
      region: t.region,
      sector: t.sector,
      procurement_type: t.procurement_type ?? null,
      deadline_at: t.deadline_at,
      has_file: !!t.has_file,
    })),
  });
  await sendEmail(env, user.email, subject, emailBody, { "List-Unsubscribe": `<${unsub}>` });

  await env.DB_USERS.batch(
    tenders.map((t) =>
      env.DB_USERS.prepare(
        `INSERT OR IGNORE INTO notifications_sent (user_id, tender_id, channel, kind) VALUES (?, ?, 'email', 'digest')`
      ).bind(user.id, t.id)
    )
  );
}

// Une notification « Rapport du jour » par utilisateur : le titre annonce le nombre d'AO et ceux qui ferment cette semaine,
// le détail (les AO eux-mêmes) est relu dans db-tenders à l'ouverture.
async function writeAppReport(env: Env, userId: string, tenders: Tender[]): Promise<void> {
  const today = Date.now();
  const soon = tenders.filter((t) => t.deadline_at && Date.parse(t.deadline_at) - today <= 7 * 86_400_000).length;
  const n = tenders.length;
  const title = `${n} nouveau${n > 1 ? "x" : ""} appel${n > 1 ? "s" : ""} d'offres pour toi`;
  const body = soon > 0 ? `${soon} ferme${soon > 1 ? "nt" : ""} d'ici 7 jours.` : null;
  const notificationId = crypto.randomUUID();
  await env.DB_USERS.batch([
    env.DB_USERS.prepare(`INSERT INTO notifications (id, user_id, kind, title, body, data) VALUES (?, ?, 'daily_report', ?, ?, ?)`).bind(
      notificationId,
      userId,
      title,
      body,
      JSON.stringify({ tenderIds: tenders.map((t) => t.id) })
    ),
    ...tenders.map((t) => env.DB_USERS.prepare(`INSERT OR IGNORE INTO app_reported (user_id, tender_id) VALUES (?, ?)`).bind(userId, t.id)),
  ]);
  await pushToUser(env, userId, { title, body: body ?? "Ouvre AOMakity pour les voir.", url: `/app?notif=${notificationId}`, tag: "daily-report" });
}
