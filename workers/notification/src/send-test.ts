import type { Env } from "./types";
import { pushToDevices } from "./push";
import type { PushSubscriptionRow } from "./webpush";

// « Envoyer un exemple » (écran Mes alertes, 30/09/2026) : une notification de cloche + une notification sur les appareils abonnés,
// pour que l'utilisateur voie à quoi ressemblent ses alertes. La cloche reçoit un rapport d'exemple qui cite le dernier AO publié
// (kind 'daily_report', aucun nouveau type). **Une seule fois par compte** (décision de Kevin) : `users.example_sent_at` (migration 035),
// pris de façon atomique avant l'envoi (deux clics simultanés n'en envoient qu'un) et rendu si la cloche n'a pas pu être écrite.
export async function sendTestNotification(env: Env, userId: string): Promise<Response> {
  const claim = await env.DB_USERS.prepare(`UPDATE users SET example_sent_at = datetime('now') WHERE id = ? AND example_sent_at IS NULL`).bind(userId).run();
  if (claim.meta.changes === 0) {
    return Response.json({ ok: false, error: { code: "already_sent", message: "Tu as déjà reçu ton exemple. Tu le retrouves dans tes notifications." } }, { status: 409 });
  }

  const id = crypto.randomUUID();
  const title = "Exemple : ton rapport du jour";
  const body = "Voici à quoi ressemblent tes notifications. Celle-ci est un exemple, tu n'as rien à faire.";
  try {
    const latest = await env.DB_TENDERS.prepare(`SELECT id FROM tenders WHERE status = 'active' ORDER BY created_at DESC LIMIT 1`).first<{ id: string }>();
    await env.DB_USERS.prepare(`INSERT INTO notifications (id, user_id, kind, title, body, data) VALUES (?, ?, 'daily_report', ?, ?, ?)`)
      .bind(id, userId, title, body, JSON.stringify({ tenderIds: latest ? [latest.id] : [], example: true }))
      .run();
  } catch (err) {
    await env.DB_USERS.prepare(`UPDATE users SET example_sent_at = NULL WHERE id = ?`).bind(userId).run();
    throw err;
  }

  const { results } = await env.DB_USERS.prepare(`SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?`).bind(userId).all<PushSubscriptionRow>();
  const devices = await pushToDevices(env, results, { title, body, url: `/app?notif=${encodeURIComponent(id)}`, tag: `test-${id}` });
  return Response.json({ ok: true, devices, registeredDevices: results.length });
}
