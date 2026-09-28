import type { Env, UserRow } from "./types";
import { generateOpaqueToken } from "./tokens";
import { getCookie, ACCESS_TOKEN_COOKIE } from "./cookies";
import { verifyAccessToken } from "./jwt";

const AUTH_PUBLIC_URL = "https://auth.makony.workers.dev";

// Identifie l'utilisateur via son cookie de session plutôt que de demander l'email en
// paramètre — évite d'exposer un endpoint public d'énumération d'emails, et l'utilisateur
// est de toute façon déjà connecté juste après l'inscription (voir register.ts).
export async function resendVerification(env: Env, request: Request): Promise<Response> {
  const token = getCookie(request, ACCESS_TOKEN_COOKIE);
  if (!token) {
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
  }

  const payload = await verifyAccessToken(env, token);
  if (!payload) {
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
  }

  const user = await env.DB.prepare(`SELECT id, email, email_verified FROM users WHERE id = ?`)
    .bind(payload.sub)
    .first<Pick<UserRow, "id" | "email" | "email_verified">>();
  if (!user) {
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
  }
  if (user.email_verified) {
    return Response.json({ ok: true, alreadyVerified: true });
  }

  // Nouveau token à chaque renvoi : invalide l'ancien lien plutôt que de le réutiliser.
  const verificationToken = generateOpaqueToken();
  await env.DB.prepare(`UPDATE users SET verification_token = ? WHERE id = ?`).bind(verificationToken, user.id).run();

  const verificationUrl = `${AUTH_PUBLIC_URL}/verify-email?token=${verificationToken}`;
  await env.NOTIFICATION.fetch("https://internal/send-verification-email", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, verificationUrl }),
  });

  return Response.json({ ok: true, alreadyVerified: false });
}
