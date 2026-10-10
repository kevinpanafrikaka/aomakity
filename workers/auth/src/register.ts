import type { Env, RegisterRequest } from "./types";
import { hashPassword } from "./password";
import { generateOpaqueToken, hashToken } from "./tokens";
import { normalizeSignupEmail } from "./signup";
import { signAccessToken } from "./jwt";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, buildSetCookie } from "./cookies";

const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

// L'email doit avoir été vérifié AVANT : /signup/send-code puis /signup/verify-code remettent un
// ticket à usage unique, exigé ici. Sans lui, n'importe qui pourrait créer un compte pour un email
// qui n'est pas le sien.
export async function register(env: Env, body: RegisterRequest): Promise<Response> {
  // Email enregistré en minuscules et sans espaces : "Kevin@Gmail.com" et "kevin@gmail.com" sont
  // le même compte (le frontend normalise aussi avant chaque appel).
  const email = normalizeSignupEmail(body.email ?? "");
  const existing = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first();
  if (existing) {
    return Response.json({ ok: false, error: { code: "email_taken", message: "Cet email est déjà utilisé" } }, { status: 409 });
  }

  const ticketHash = body.ticket ? await hashToken(body.ticket) : null;
  const pending = ticketHash
    ? await env.DB.prepare(`SELECT 1 AS ok FROM pending_signups WHERE email = ? AND ticket_hash = ? AND ticket_expires_at > ?`)
        .bind(email, ticketHash, new Date().toISOString())
        .first()
    : null;
  if (!pending) {
    return Response.json(
      {
        ok: false,
        error: {
          code: "verification_required",
          message: "Ta vérification a expiré ou n'a pas eu lieu. Recommence depuis ton email.",
        },
      },
      { status: 401 }
    );
  }

  const companyId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);
  // Pas de champ entreprise à l'inscription (décision du 26/09/2026) : nom provisoire
  // invisible pour l'utilisateur, remplacé par le vrai nom au passage à l'Entreprise
  // (voir user/src/company.ts, déjà découplé de l'inscription).
  const companyName = body.companyName ?? email.split("@")[0];

  // email_verified = 1 d'office : le ticket prouve que l'email a été vérifié. Le ticket est brûlé
  // dans la même transaction (usage unique).
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO companies (id, name) VALUES (?, ?)`).bind(companyId, companyName),
    env.DB.prepare(
      `INSERT INTO users (id, company_id, email, password_hash, email_verified, plan)
       VALUES (?, ?, ?, ?, 1, 'free')`
    ).bind(userId, companyId, email, passwordHash),
    env.DB.prepare(`DELETE FROM pending_signups WHERE email = ?`).bind(email),
  ]);

  const accessToken = await signAccessToken(env, { sub: userId, companyId, plan: "free", isAdmin: false });
  const refreshToken = generateOpaqueToken();
  const refreshTokenHash = await hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000).toISOString();

  await env.DB.prepare(`INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), userId, refreshTokenHash, expiresAt)
    .run();

  const response = Response.json({ ok: true, userId, companyId });
  response.headers.append("Set-Cookie", buildSetCookie(ACCESS_TOKEN_COOKIE, accessToken, ACCESS_TOKEN_TTL_SECONDS));
  response.headers.append("Set-Cookie", buildSetCookie(REFRESH_TOKEN_COOKIE, refreshToken, REFRESH_TOKEN_TTL_SECONDS));
  return response;
}
