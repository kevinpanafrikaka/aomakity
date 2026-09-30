import type { Env } from "./types";

// Lien de désabonnement sans connexion (30/09/2026). Le jeton est une signature HMAC-SHA256 de « identifiant.type » avec INTERNAL_SECRET :
// il ne peut être fabriqué que par nous, ne contient aucune donnée personnelle, et ne donne le droit que de couper ou de rétablir CE
// type d'email pour CETTE personne. Le lien mène à une page qui demande une confirmation : un clic automatique d'un antivirus ou d'un
// aperçu de messagerie ne désabonne donc personne.
export type EmailKind = "digest" | "instant";

const COLUMN: Record<EmailKind, string> = { digest: "digest_enabled", instant: "instant_enabled" };

function toBase64Url(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(env: Env, userId: string, kind: EmailKind): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.INTERNAL_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`unsub.${userId}.${kind}`)));
}

export async function unsubscribeUrl(env: Env, appUrl: string, userId: string, kind: EmailKind): Promise<string> {
  const token = await sign(env, userId, kind);
  return `${appUrl}/desabonnement?u=${encodeURIComponent(userId)}&k=${kind}&t=${token}`;
}

// POST /unsubscribe { u, k, t, enable? } : public, protégé par le jeton. enable=true rétablit l'envoi (bouton « Réactiver »).
export async function handleUnsubscribe(env: Env, request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { u?: string; k?: string; t?: string; enable?: boolean } | null;
  const kind = body?.k as EmailKind | undefined;
  if (!body?.u || !body.t || !kind || !(kind in COLUMN)) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "Lien invalide" } }, { status: 400 });
  }
  const expected = await sign(env, body.u, kind);
  // Comparaison à durée constante.
  const a = new TextEncoder().encode(expected);
  const b = new TextEncoder().encode(body.t);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ (b[i] ?? 0);
  if (diff !== 0) return Response.json({ ok: false, error: { code: "invalid_token", message: "Lien invalide ou expiré" } }, { status: 403 });

  await env.DB_USERS.prepare(`UPDATE users SET ${COLUMN[kind]} = ? WHERE id = ?`).bind(body.enable ? 1 : 0, body.u).run();
  return Response.json({ ok: true, kind, enabled: body.enable ? true : false });
}
