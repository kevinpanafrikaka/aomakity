import type { Env, MatchedUser } from "./types";

// Un tender déclenche une alerte seulement si son secteur ET sa région font partie de
// ceux suivis par l'utilisateur (pas juste l'un des deux) — décision produit du 24/09/2026.
export async function matchUsersForTender(
  env: Env,
  sector: string | null,
  region: string | null,
  plans: Array<"pro" | "entreprise">
): Promise<MatchedUser[]> {
  if (!sector || !region) return [];

  const placeholders = plans.map(() => "?").join(",");
  const { results } = await env.DB_USERS.prepare(
    `SELECT DISTINCT u.id, u.email, u.whatsapp_number, u.plan
     FROM users u
     WHERE u.email_verified = 1
       AND u.plan IN (${placeholders})
       AND EXISTS (SELECT 1 FROM alert_sectors a WHERE a.user_id = u.id AND a.sector = ?)
       AND EXISTS (SELECT 1 FROM alert_regions a WHERE a.user_id = u.id AND a.region = ?)`
  )
    .bind(...plans, sector, region)
    .all<MatchedUser>();

  return results;
}

export async function alreadyNotified(
  env: Env,
  userId: string,
  tenderId: string,
  channel: "email" | "whatsapp",
  kind: "new" | "reminder"
): Promise<boolean> {
  const row = await env.DB_USERS.prepare(
    `SELECT 1 FROM notifications_sent WHERE user_id = ? AND tender_id = ? AND channel = ? AND kind = ?`
  )
    .bind(userId, tenderId, channel, kind)
    .first();
  return row !== null;
}

export async function recordNotified(
  env: Env,
  userId: string,
  tenderId: string,
  channel: "email" | "whatsapp",
  kind: "new" | "reminder"
): Promise<void> {
  await env.DB_USERS.prepare(
    `INSERT OR IGNORE INTO notifications_sent (user_id, tender_id, channel, kind) VALUES (?, ?, ?, ?)`
  )
    .bind(userId, tenderId, channel, kind)
    .run();
}
