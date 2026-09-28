import type { Env, Tender } from "./types";
import { matchUsersForTender } from "./match";
import { notifyUser } from "./notify";

// Rappel J-2 : exclusivité Entreprise (voir grille tarifaire). Tourne une fois par jour
// (cron 07:00 UTC) ; notifications_sent empêche un doublon si le cron rejoue le même jour.
export async function runDigest(env: Env): Promise<void> {
  const { results: tenders } = await env.DB_TENDERS.prepare(
    `SELECT id, title, summary, buyer, region, sector, deadline_at, source_url
     FROM tenders
     WHERE status = 'active' AND date(deadline_at) = date('now', '+2 days')`
  ).all<Tender>();

  for (const tender of tenders) {
    const users = await matchUsersForTender(env, tender.sector, tender.region, ["entreprise"]);
    for (const user of users) {
      await notifyUser(env, user, tender, "reminder");
    }
  }
}
