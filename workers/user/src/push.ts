import type { AuthedUser, Env } from "./types";

// Abonnements aux notifications de l'appareil (Web Push). Le navigateur fournit l'adresse du service de push et deux clés ;
// l'envoi se fait depuis le worker notification. Clé publique VAPID : variable du worker (publique par nature).
const ENDPOINT = /^https:\/\/[A-Za-z0-9.-]+(:\d+)?\/[^\s]{8,1500}$/;
const KEY = /^[A-Za-z0-9_-]{16,128}$/;

export function pushKey(env: Env): Response {
  return Response.json({ ok: true, publicKey: env.VAPID_PUBLIC_KEY ?? null });
}

export async function subscribePush(
  env: Env,
  auth: AuthedUser,
  body: { endpoint?: string; keys?: { p256dh?: string; auth?: string } },
  userAgent: string | null
): Promise<Response> {
  const endpoint = body.endpoint ?? "";
  const p256dh = body.keys?.p256dh ?? "";
  const secret = body.keys?.auth ?? "";
  if (!ENDPOINT.test(endpoint) || !KEY.test(p256dh) || !KEY.test(secret)) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "Abonnement invalide" } }, { status: 400 });
  }
  // Même adresse = même appareil : on la réattribue à l'utilisateur connecté (changement de compte sur un même navigateur).
  await env.DB.prepare(
    `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent`
  )
    .bind(crypto.randomUUID(), auth.userId, endpoint, p256dh, secret, (userAgent ?? "").slice(0, 200))
    .run();
  return Response.json({ ok: true });
}

export async function unsubscribePush(env: Env, auth: AuthedUser, body: { endpoint?: string }): Promise<Response> {
  if (body.endpoint) await env.DB.prepare(`DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?`).bind(body.endpoint, auth.userId).run();
  return Response.json({ ok: true });
}
