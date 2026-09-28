import type { Env, Tender } from "./types";
import { sendEmail } from "./channels/email";
import { digestEmailMessage } from "./templates";

interface DigestUser {
  id: string;
  email: string;
}

// Tourne toutes les heures (voir wrangler.toml) — traite Pro ET Entreprise dont digest_hour
// correspond à l'heure UTC courante (décision du 27/09/2026 : Entreprise cumule ce rapport
// groupé ET les alertes instantanées existantes, voir handle-new-tender.ts). Guinée = UTC+0
// toute l'année, digest_hour est donc directement comparable à l'heure UTC sans conversion
// (voir migrations/008-pro-digest.sql).
export async function runDailyDigest(env: Env, hour: number): Promise<void> {
  const { results: users } = await env.DB_USERS.prepare(
    `SELECT id, email FROM users WHERE plan IN ('pro', 'entreprise') AND email_verified = 1 AND digest_hour = ?`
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
  if (sectors.length === 0 || regions.length === 0) return;

  // db-tenders est une base D1 distincte de db-users : pas de JOIN possible, on filtre ici
  // puis on recoupe avec notifications_sent (db-users) côté application.
  const sectorPlaceholders = sectors.map(() => "?").join(",");
  const regionPlaceholders = regions.map(() => "?").join(",");
  const { results: candidates } = await env.DB_TENDERS.prepare(
    `SELECT id, title, summary, buyer, region, sector, deadline_at, source_url FROM tenders
     WHERE status = 'active' AND sector IN (${sectorPlaceholders})
       AND (region IN (${regionPlaceholders}) OR region = 'National')`
  )
    .bind(...sectors, ...regions)
    .all<Tender>();

  if (candidates.length === 0) return;

  const { results: alreadySent } = await env.DB_USERS.prepare(
    `SELECT tender_id FROM notifications_sent
     WHERE user_id = ? AND channel = 'email' AND kind = 'digest' AND tender_id IN (${candidates.map(() => "?").join(",")})`
  )
    .bind(user.id, ...candidates.map((t) => t.id))
    .all<{ tender_id: string }>();
  const sentIds = new Set(alreadySent.map((r) => r.tender_id));
  const tenders = candidates.filter((t) => !sentIds.has(t.id));
  if (tenders.length === 0) return;

  const { subject, emailBody } = digestEmailMessage(tenders);
  await sendEmail(env, user.email, subject, emailBody);

  await env.DB_USERS.batch(
    tenders.map((t) =>
      env.DB_USERS.prepare(
        `INSERT OR IGNORE INTO notifications_sent (user_id, tender_id, channel, kind) VALUES (?, ?, 'email', 'digest')`
      ).bind(user.id, t.id)
    )
  );
}
