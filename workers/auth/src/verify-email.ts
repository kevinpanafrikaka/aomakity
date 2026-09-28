import type { Env } from "./types";

function htmlPage(title: string, message: string): Response {
  return new Response(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title></head><body><h1>${title}</h1><p>${message}</p></body></html>`, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export async function verifyEmail(env: Env, token: string | null): Promise<Response> {
  if (!token) return htmlPage("Lien invalide", "Ce lien de vérification est invalide.");

  const user = await env.DB.prepare(`SELECT id FROM users WHERE verification_token = ?`).bind(token).first();
  if (!user) return htmlPage("Lien invalide ou déjà utilisé", "Ce lien de vérification est invalide ou a déjà été utilisé.");

  await env.DB.prepare(`UPDATE users SET email_verified = 1, verification_token = NULL WHERE verification_token = ?`)
    .bind(token)
    .run();

  return htmlPage("Email vérifié", "Ton adresse email a bien été vérifiée. Tu peux fermer cette page.");
}
