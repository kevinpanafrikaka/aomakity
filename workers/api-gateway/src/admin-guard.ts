import type { Env } from "./types";

// Version admin (10/10/2026) : remplace le secret partagé unique par une vraie vérification de session — on
// relaie le cookie de la requête au worker `user` via Service Binding (pas un vrai aller-retour réseau, et aucun
// secret à déployer ici), qui décode le jeton déjà en place et répond `isAdmin` d'après `users.is_admin`
// (porté dans le jeton, donc pas de requête en base à chaque appel). Aucune session → pas admin, par défaut.
export async function isAdminAuthorized(request: Request, env: Env): Promise<boolean> {
  const cookie = request.headers.get("Cookie");
  if (!cookie) return false;
  try {
    const response = await env.USER.fetch("https://user/internal/admin-check", { headers: { Cookie: cookie } });
    if (!response.ok) return false;
    const data = await response.json<{ ok: boolean; isAdmin: boolean }>();
    return data.ok && data.isAdmin === true;
  } catch {
    return false;
  }
}
