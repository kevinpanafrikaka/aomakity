import type { Env, MatchedUser } from "./types";

// Un AO déclenche une alerte si son secteur fait partie de ceux suivis par l'utilisateur ET s'il est dans la zone
// de son forfait (décision de Kevin du 26/12/2026, remplace les règles du 24/09 et du 28/09/2026) :
// - Nakry (plan « pro ») : seulement les AO situés à Conakry ; les régions enregistrées ne comptent pas.
// - Nimba (plan « entreprise ») : les régions choisies (toutes s'il n'en a choisi aucune), plus les AO nationaux,
//   internationaux et ceux dont le lieu est inconnu.
// Même règle dans daily-digest.ts (regionClause).
export async function matchUsersForTender(
  env: Env,
  sector: string | null,
  region: string | null,
  plans: Array<"pro" | "entreprise">
): Promise<MatchedUser[]> {
  if (!sector || plans.length === 0) return [];

  const placeholders = plans.map(() => "?").join(",");
  const openZone = region === null || region === "National" || region === "International" ? 1 : 0;
  const { results } = await env.DB_USERS.prepare(
    `SELECT DISTINCT u.id, u.email, u.whatsapp_number, u.plan, u.first_name
     FROM users u
     WHERE u.email_verified = 1
       AND u.instant_enabled = 1
       AND u.plan IN (${placeholders})
       AND EXISTS (SELECT 1 FROM alert_sectors a WHERE a.user_id = u.id AND a.sector = ?)
       AND (
         (u.plan = 'pro' AND ? = 'Conakry')
         OR (u.plan = 'entreprise' AND (
           ? = 1
           OR NOT EXISTS (SELECT 1 FROM alert_regions a WHERE a.user_id = u.id)
           OR EXISTS (SELECT 1 FROM alert_regions a WHERE a.user_id = u.id AND a.region = ?)
         ))
       )`
  )
    .bind(...plans, sector, region ?? "", openZone, region ?? "")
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
