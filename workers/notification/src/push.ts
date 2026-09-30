import type { Env } from "./types";
import { sendWebPush, type PushSubscriptionRow } from "./webpush";

// Envoi d'une notification sur les appareils abonnés d'un utilisateur (30/09/2026). Appelé chaque fois qu'une notification de
// cloche est créée : les interrupteurs de /alertes s'appliquent donc aussi aux appareils. Jamais bloquant : une erreur d'envoi
// est journalisée, elle ne fait pas échouer la notification. Abonnements expirés (404/410) supprimés.
const MAX_DEVICES = 5;

export interface PushMessage {
  title: string;
  body: string;
  url: string; // chemin ouvert au clic
  tag?: string;
  icon?: string; // logo de la source ou de l'acheteur (adresse complète), comme dans la cloche
}

function vapid(env: Env) {
  return { privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK) as JsonWebKey, publicKey: env.VAPID_PUBLIC_KEY, subject: env.FRONTEND_URL ?? "https://frontend.makony.workers.dev" };
}

// Adresse complète d'un logo : les logos des sources sont des fichiers du site (« /sources/... »), ceux des acheteurs déjà des adresses complètes.
export function logoUrl(env: Env, logo: string | null | undefined): string | undefined {
  if (!logo) return undefined;
  return logo.startsWith("/") ? `${env.FRONTEND_URL ?? "https://frontend.makony.workers.dev"}${logo}` : logo;
}

export async function pushToDevices(env: Env, devices: PushSubscriptionRow[], message: PushMessage): Promise<number> {
  if (devices.length === 0 || !env.VAPID_PRIVATE_JWK) return 0;
  const keys = vapid(env);
  let sent = 0;
  for (const device of devices.slice(0, MAX_DEVICES)) {
    const result = await sendWebPush(device, message, keys);
    if (result === "ok") {
      sent++;
      await env.DB_USERS.prepare(`UPDATE push_subscriptions SET last_ok_at = datetime('now') WHERE id = ?`).bind(device.id).run();
    } else if (result === "gone") {
      await env.DB_USERS.prepare(`DELETE FROM push_subscriptions WHERE id = ?`).bind(device.id).run();
    }
  }
  return sent;
}

export async function pushToUser(env: Env, userId: string, message: PushMessage): Promise<void> {
  try {
    const { results } = await env.DB_USERS.prepare(`SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?`).bind(userId).all<PushSubscriptionRow>();
    await pushToDevices(env, results, message);
  } catch (err) {
    console.log(JSON.stringify({ level: "error", worker: "notification", message: `push: ${String(err)}` }));
  }
}

// Annonces d'AOMakity (saisies à la main dans `announcements`) : envoyées une fois à tous les appareils abonnés, au plus tard dans
// l'heure (cron horaire). Seules les annonces de moins de 2 jours sont envoyées, pour ne pas inonder si la colonne est ajoutée plus tard.
export async function pushAnnouncements(env: Env): Promise<void> {
  const { results: fresh } = await env.DB_USERS.prepare(
    `SELECT id, title, body, link FROM announcements WHERE pushed_at IS NULL AND created_at >= datetime('now', '-2 days') ORDER BY created_at ASC LIMIT 3`
  ).all<{ id: string; title: string; body: string; link: string | null }>();
  for (const announcement of fresh) {
    await env.DB_USERS.prepare(`UPDATE announcements SET pushed_at = datetime('now') WHERE id = ?`).bind(announcement.id).run();
    const { results: devices } = await env.DB_USERS.prepare(`SELECT id, endpoint, p256dh, auth FROM push_subscriptions ORDER BY created_at LIMIT 40`).all<PushSubscriptionRow>();
    await pushToDevices(env, devices, { title: announcement.title, body: announcement.body, url: announcement.link ?? `/app?notif=${encodeURIComponent(announcement.id)}`, tag: `announcement-${announcement.id}` });
  }
}
