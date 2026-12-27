import type { Env } from "./types";
import { generateOpaqueToken, generateVerificationCode, hashToken } from "./tokens";

// Même durée que la réinitialisation de mot de passe : un code se tape tout de suite depuis
// l'email ouvert sur le même appareil.
export const SIGNUP_CODE_TTL_SECONDS = 10 * 60;
// Temps laissé pour choisir un mot de passe une fois le code validé.
export const SIGNUP_TICKET_TTL_SECONDS = 30 * 60;
// Volontairement bas : un code à 6 chiffres n'a que 1 million de combinaisons.
const MAX_ATTEMPTS = 5;

export interface SendSignupCodeRequest {
  email: string;
}

export interface VerifySignupCodeRequest {
  email: string;
  code: string;
}

// Les emails de l'inscription en attente sont comparés en minuscules et sans espaces autour :
// "Kevin@Gmail.com" et "kevin@gmail.com " doivent retrouver la même ligne entre l'envoi du code,
// sa vérification et la création du compte.
export function normalizeSignupEmail(email: string): string {
  return email.trim().toLowerCase();
}

function looksLikeEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Envoie un code à un email qui n'a pas encore de compte. Un email qui a déjà un compte ne
// reçoit rien (évite d'inonder de codes un utilisateur existant) : la réponse est identique.
export async function sendSignupCode(env: Env, body: SendSignupCodeRequest): Promise<Response> {
  const email = normalizeSignupEmail(body.email ?? "");
  if (!looksLikeEmail(email)) {
    return Response.json({ ok: false, error: { code: "invalid_request", message: "Email invalide" } }, { status: 400 });
  }

  const existing = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first();
  if (existing) return Response.json({ ok: true });

  const code = generateVerificationCode();
  const codeHash = await hashToken(code);
  const expiresAt = new Date(Date.now() + SIGNUP_CODE_TTL_SECONDS * 1000).toISOString();

  // Nouveau code = ancien code invalidé, compteur d'essais remis à zéro, ancien ticket annulé.
  await env.DB.prepare(
    `INSERT INTO pending_signups (email, code_hash, code_expires_at, attempts, ticket_hash, ticket_expires_at)
     VALUES (?, ?, ?, 0, NULL, NULL)
     ON CONFLICT(email) DO UPDATE SET
       code_hash = excluded.code_hash,
       code_expires_at = excluded.code_expires_at,
       attempts = 0,
       ticket_hash = NULL,
       ticket_expires_at = NULL`
  )
    .bind(email, codeHash, expiresAt)
    .run();

  const sent = await env.NOTIFICATION.fetch("https://internal/send-verification-email", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email, code }),
  }).catch(() => null);
  // Email non parti (service d'envoi en panne, quota atteint) : le dire, au lieu de laisser attendre un code qui n'arrivera pas.
  if (!sent?.ok) {
    console.error(JSON.stringify({ level: "error", message: "code d'inscription non envoyé", status: sent?.status ?? null }));
    return Response.json(
      { ok: false, error: { code: "email_failed", message: "L'email n'a pas pu être envoyé. Réessaie dans quelques minutes." } },
      { status: 502 }
    );
  }

  return Response.json({ ok: true });
}

// Une seule réponse d'échec pour un email sans inscription en attente, un code faux, expiré ou
// épuisé : distinguer ces cas révélerait quels emails ont une inscription en cours.
function invalidCode(): Response {
  return Response.json(
    { ok: false, error: { code: "invalid_code", message: "Code invalide ou expiré. Redemande un nouveau code." } },
    { status: 401 }
  );
}

export async function verifySignupCode(env: Env, body: VerifySignupCodeRequest): Promise<Response> {
  const email = normalizeSignupEmail(body.email ?? "");
  if (!looksLikeEmail(email) || !body.code) {
    return Response.json({ ok: false, error: { code: "invalid_request", message: "Email et code requis" } }, { status: 400 });
  }

  const pending = await env.DB.prepare(
    `SELECT code_hash, code_expires_at, attempts FROM pending_signups WHERE email = ?`
  )
    .bind(email)
    .first<{ code_hash: string; code_expires_at: string; attempts: number }>();

  if (!pending || new Date(pending.code_expires_at).getTime() < Date.now() || pending.attempts >= MAX_ATTEMPTS) {
    return invalidCode();
  }

  if ((await hashToken(body.code.trim())) !== pending.code_hash) {
    await env.DB.prepare(`UPDATE pending_signups SET attempts = attempts + 1 WHERE email = ?`).bind(email).run();
    return invalidCode();
  }

  // Code bon : le code est brûlé (usage unique) et remplacé par un ticket que /register exigera.
  const ticket = generateOpaqueToken();
  const ticketHash = await hashToken(ticket);
  const ticketExpiresAt = new Date(Date.now() + SIGNUP_TICKET_TTL_SECONDS * 1000).toISOString();

  await env.DB.prepare(
    `UPDATE pending_signups
     SET code_hash = '', code_expires_at = '1970-01-01T00:00:00.000Z', attempts = 0,
         ticket_hash = ?, ticket_expires_at = ?
     WHERE email = ?`
  )
    .bind(ticketHash, ticketExpiresAt, email)
    .run();

  return Response.json({ ok: true, ticket });
}
