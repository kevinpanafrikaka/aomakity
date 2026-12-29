import type { Env } from "./types";
import { hashToken } from "./tokens";
import { REFRESH_TOKEN_COOKIE, getCookie } from "./cookies";

// « Ce navigateur a-t-il une session valide ? » : question posée par le site public (aomakity.com) pour choisir entre
// « Se connecter » et « Ouvrir mon espace ». Lecture seule : contrairement à /refresh, le jeton n'est PAS renouvelé, donc
// aucun risque de déconnecter l'application ouverte dans un autre onglet. Ne dit rien d'autre sur le compte.
export async function sessionStatus(env: Env, request: Request): Promise<Response> {
  const token = getCookie(request, REFRESH_TOKEN_COOKIE);
  const row = token
    ? await env.DB.prepare(
        `SELECT 1 AS ok FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.refresh_token_hash = ? AND s.expires_at > datetime('now')`
      )
        .bind(await hashToken(token))
        .first()
    : null;
  return Response.json({ ok: true, signedIn: row !== null }, { headers: { "Cache-Control": "no-store" } });
}
