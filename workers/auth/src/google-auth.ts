import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Env, UserRow } from "./types";
import { generateOpaqueToken, hashToken } from "./tokens";
import { signAccessToken } from "./jwt";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, buildSetCookie } from "./cookies";

const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

// Clés publiques Google — mises en cache par jose entre les invocations (isolate réutilisé),
// pas besoin de secret côté serveur : on vérifie juste la signature d'un jeton que Google a
// déjà émis directement au frontend (flux "ID token", pas le flux "authorization code").
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export interface GoogleAuthRequest {
  idToken: string;
}

// Valeur non dérivée d'un mot de passe réel — ne peut jamais matcher via verifyPassword,
// donc ce compte ne peut se connecter que par Google. Évite de recréer la table users pour
// rendre password_hash nullable (voir migrations/006-onboarding-and-oauth.sql).
async function unusablePasswordHash(): Promise<string> {
  return `google-oauth:${generateOpaqueToken()}`;
}

export async function googleAuth(env: Env, body: GoogleAuthRequest): Promise<Response> {
  let payload;
  try {
    ({ payload } = await jwtVerify(body.idToken, GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: env.GOOGLE_CLIENT_ID,
    }));
  } catch {
    return Response.json({ ok: false, error: { code: "invalid_token", message: "Jeton Google invalide" } }, { status: 401 });
  }

  const googleSub = payload.sub as string;
  const email = payload.email as string | undefined;
  const name = payload.name as string | undefined;
  if (!email || payload.email_verified !== true) {
    return Response.json({ ok: false, error: { code: "email_not_verified", message: "Email Google non vérifié" } }, { status: 401 });
  }

  let user = await env.DB.prepare(
    `SELECT id, company_id, email, email_verified, plan FROM users WHERE google_sub = ?`
  )
    .bind(googleSub)
    .first<Pick<UserRow, "id" | "company_id" | "email" | "email_verified" | "plan">>();

  let isNewUser = false;

  if (!user) {
    // Pas encore lié par google_sub — un compte email/mot de passe existant sur le même
    // email est lié automatiquement (Google garantit l'email vérifié), décision du
    // 26/09/2026 avec Kevin. Sinon, création d'un nouveau compte.
    const existingByEmail = await env.DB.prepare(
      `SELECT id, company_id, email, email_verified, plan FROM users WHERE email = ?`
    )
      .bind(email)
      .first<Pick<UserRow, "id" | "company_id" | "email" | "email_verified" | "plan">>();

    if (existingByEmail) {
      await env.DB.prepare(`UPDATE users SET google_sub = ?, email_verified = 1 WHERE id = ?`)
        .bind(googleSub, existingByEmail.id)
        .run();
      user = { ...existingByEmail, email_verified: 1 };
    } else {
      isNewUser = true;
      const companyId = crypto.randomUUID();
      const userId = crypto.randomUUID();
      const placeholderCompanyName = name ?? email.split("@")[0];
      const passwordHash = await unusablePasswordHash();

      await env.DB.batch([
        env.DB.prepare(`INSERT INTO companies (id, name) VALUES (?, ?)`).bind(companyId, placeholderCompanyName),
        env.DB.prepare(
          `INSERT INTO users (id, company_id, email, password_hash, email_verified, plan, auth_provider, google_sub, full_name)
           VALUES (?, ?, ?, ?, 1, 'free', 'google', ?, ?)`
        ).bind(userId, companyId, email, passwordHash, googleSub, name ?? null),
      ]);

      user = { id: userId, company_id: companyId, email, email_verified: 1, plan: "free" };
    }
  }

  const accessToken = await signAccessToken(env, { sub: user.id, companyId: user.company_id, plan: user.plan });
  const refreshToken = generateOpaqueToken();
  const refreshTokenHash = await hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000).toISOString();

  await env.DB.prepare(`INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), user.id, refreshTokenHash, expiresAt)
    .run();

  const response = Response.json({ ok: true, userId: user.id, companyId: user.company_id, isNewUser });
  response.headers.append("Set-Cookie", buildSetCookie(ACCESS_TOKEN_COOKIE, accessToken, ACCESS_TOKEN_TTL_SECONDS));
  response.headers.append("Set-Cookie", buildSetCookie(REFRESH_TOKEN_COOKIE, refreshToken, REFRESH_TOKEN_TTL_SECONDS));
  return response;
}
