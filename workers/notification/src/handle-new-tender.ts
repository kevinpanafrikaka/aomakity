import type { Env, NotificationQueueMessage, Tender } from "./types";
import { matchUsersForTender } from "./match";
import { notifyUser } from "./notify";

export async function handleNewTender(env: Env, message: NotificationQueueMessage): Promise<void> {
  const tender = await env.DB_TENDERS.prepare(
    `SELECT id, title, display_title, summary, buyer, region, sector, procurement_type, deadline_at, source_url,
       (pdf_url IS NOT NULL OR image_keys IS NOT NULL) AS has_file FROM tenders WHERE id = ? AND status = 'active'`
  )
    .bind(message.tenderId)
    .first<Tender>();

  if (!tender) {
    throw new Error(`Tender introuvable dans db-tenders : ${message.tenderId}`);
  }

  // Pro reçoit un rapport quotidien groupé (voir daily-digest.ts), pas d'alerte instantanée
  // — décision du 27/09/2026. Entreprise garde l'alerte immédiate ici ET reçoit en plus le
  // rapport quotidien (même mécanisme daily-digest.ts, plan inclus depuis le 27/09/2026).
  const users = await matchUsersForTender(env, tender.sector, tender.region, ["entreprise"]);

  for (const user of users) {
    await notifyUser(env, user, tender, "new");
  }
}
