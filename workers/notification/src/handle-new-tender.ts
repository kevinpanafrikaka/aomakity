import type { Env, NotificationQueueMessage, Tender } from "./types";
import { matchUsersForTender } from "./match";
import { notifyUser } from "./notify";
import { notifyFollowers } from "./follows";

export async function handleNewTender(env: Env, message: NotificationQueueMessage): Promise<void> {
  const tender = await env.DB_TENDERS.prepare(
    `SELECT id, title, display_title, summary, buyer, region, sector, procurement_type, deadline_at, source_url, source, buyer_id,
       (pdf_url IS NOT NULL OR image_keys IS NOT NULL) AS has_file FROM tenders WHERE id = ? AND status = 'active'`
  )
    .bind(message.tenderId)
    .first<Tender>();

  if (!tender) {
    throw new Error(`Tender introuvable dans db-tenders : ${message.tenderId}`);
  }

  // Sources et acheteurs suivis (30/09/2026) : une notification dans la cloche par AO ; la raison sert aussi à l'alerte email.
  const followReasons = await notifyFollowers(env, tender);

  // Alerte immédiate pour Nakry (pro) ET Nimba (entreprise), en plus du rapport quotidien (daily-digest.ts).
  // Décision de Kevin du 26/12/2026 (remplace celle du 27/09/2026) : la seule différence entre les deux forfaits
  // est la zone (Conakry pour Nakry, toute la Guinée pour Nimba), appliquée par matchUsersForTender.
  const users = await matchUsersForTender(env, tender.sector, tender.region, ["pro", "entreprise"]);

  for (const user of users) {
    await notifyUser(env, user, tender, "new", followReasons.get(user.id) ?? []);
  }
}
