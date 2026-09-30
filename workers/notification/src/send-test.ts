import type { Env } from "./types";
import { pushToDevices } from "./push";
import type { PushSubscriptionRow } from "./webpush";

// « Envoyer un exemple » (écran Mes alertes, 30/09/2026) : une notification de cloche + une notification sur les appareils abonnés,
// pour que l'utilisateur voie à quoi ressemblent ses alertes. La cloche reçoit un rapport d'exemple qui cite le dernier AO publié
// (kind 'daily_report', aucun nouveau type). Au plus un exemple par heure et par utilisateur.
export async function sendTestNotification(env: Env, userId: string): Promise<Response> {
  const recent = await env.DB_USERS.prepare(
    `SELECT CAST((julianday(created_at, '+1 hour') - julianday('now')) * 1440 AS INTEGER) + 1 AS minutes_left
     FROM notifications WHERE user_id = ? AND title LIKE 'Exemple :%' AND created_at >= datetime('now', '-1 hour')
     ORDER BY created_at DESC LIMIT 1`
  )
    .bind(userId)
    .first<{ minutes_left: number }>();
  if (recent) {
    const wait = Math.max(1, recent.minutes_left);
    return Response.json(
      { ok: false, error: { code: "rate_limited", message: `Un exemple est déjà parti récemment. Tu pourras en renvoyer un dans ${wait} minute${wait > 1 ? "s" : ""}.` } },
      { status: 429 }
    );
  }

  const latest = await env.DB_TENDERS.prepare(`SELECT id FROM tenders WHERE status = 'active' ORDER BY created_at DESC LIMIT 1`).first<{ id: string }>();
  const id = crypto.randomUUID();
  const title = "Exemple : ton rapport du jour";
  const body = "Voici à quoi ressemblent tes notifications. Celle-ci est un exemple, tu n'as rien à faire.";
  await env.DB_USERS.prepare(`INSERT INTO notifications (id, user_id, kind, title, body, data) VALUES (?, ?, 'daily_report', ?, ?, ?)`)
    .bind(id, userId, title, body, JSON.stringify({ tenderIds: latest ? [latest.id] : [], example: true }))
    .run();

  const { results } = await env.DB_USERS.prepare(`SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?`).bind(userId).all<PushSubscriptionRow>();
  const devices = await pushToDevices(env, results, { title, body, url: `/app?notif=${encodeURIComponent(id)}`, tag: `test-${id}` });
  return Response.json({ ok: true, devices, registeredDevices: results.length });
}
