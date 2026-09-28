import type { Env } from "./types";

export interface CheckEmailRequest {
  email: string;
}

// Révèle volontairement si un email est déjà utilisé (contrairement à login, qui garde un
// message générique) — nécessaire pour le flux "un seul champ email, l'app décide"
// (décision produit avec Kevin) : le frontend doit savoir avant de montrer soit "entre ton
// mot de passe" (compte existant) soit "crée ton mot de passe" (nouveau compte). Le
// compromis d'énumération est accepté ici, mitigé par le rate-limit IP (voir index.ts).
export async function checkEmail(env: Env, body: CheckEmailRequest): Promise<Response> {
  const existing = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(body.email).first();
  return Response.json({ ok: true, exists: existing !== null });
}
