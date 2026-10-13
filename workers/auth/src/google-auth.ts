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

// Photo de profil Google : recopiée dans notre bucket (jamais liée en direct, l'adresse Google peut changer). Seules les
// adresses googleusercontent.com en https sont téléchargées, taille plafonnée, type vérifié par les premiers octets.
const MAX_AVATAR_BYTES = 512 * 1024;

async function importGooglePicture(env: Env, userId: string, picture: string | undefined): Promise<void> {
  if (!picture) return;
  try {
    const url = new URL(picture);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".googleusercontent.com")) return;
    // Google sert « =s96-c » par défaut ; on demande 256 px, comme nos photos importées à la main.
    const href = url.href.replace(/=s\d+(-c)?$/, "") + "=s256-c";
    const response = await fetch(href);
    if (!response.ok) return;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_AVATAR_BYTES) return;
    let ext: "jpg" | "png" | "webp" | null = null;
    let type = "";
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) [ext, type] = ["jpg", "image/jpeg"];
    else if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) [ext, type] = ["png", "image/png"];
    else if (bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) [ext, type] = ["webp", "image/webp"];
    if (!ext) return;
    const id = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const key = `avatars/users/${userId}/${id}.${ext}`;
    await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type } });
    // Ne remplace jamais une photo déjà choisie par la personne.
    const result = await env.DB.prepare(`UPDATE users SET avatar_key = ? WHERE id = ? AND avatar_key IS NULL`).bind(key, userId).run();
    if (!result.meta.changes) await env.MEDIA.delete(key);
  } catch {
    // La photo est un confort : un échec ne doit jamais empêcher la connexion.
  }
}

// Prénom et nom pour préremplir le formulaire de profil : champs Google, sinon découpage du nom complet.
function splitName(payload: { given_name?: unknown; family_name?: unknown }, fullName: string | undefined): { first: string | null; last: string | null } {
  const given = typeof payload.given_name === "string" ? payload.given_name.trim() : "";
  const family = typeof payload.family_name === "string" ? payload.family_name.trim() : "";
  if (given || family) return { first: given || null, last: family || null };
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: null, last: null };
  return { first: parts[0] ?? null, last: parts.length > 1 ? parts.slice(1).join(" ") : null };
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
  const email = (payload.email as string | undefined)?.trim().toLowerCase();
  const name = payload.name as string | undefined;
  if (!email || payload.email_verified !== true) {
    return Response.json({ ok: false, error: { code: "email_not_verified", message: "Email Google non vérifié" } }, { status: 401 });
  }

  let user = await env.DB.prepare(
    `SELECT id, company_id, email, email_verified, plan, is_admin FROM users WHERE google_sub = ?`
  )
    .bind(googleSub)
    .first<Pick<UserRow, "id" | "company_id" | "email" | "email_verified" | "plan" | "is_admin">>();

  let isNewUser = false;
  const names = splitName(payload, name);

  if (!user) {
    // Pas encore lié par google_sub — un compte email/mot de passe existant sur le même
    // email est lié automatiquement (Google garantit l'email vérifié), décision du
    // 26/09/2026 avec Kevin. Sinon, création d'un nouveau compte.
    const existingByEmail = await env.DB.prepare(
      `SELECT id, company_id, email, email_verified, plan, is_admin FROM users WHERE email = ?`
    )
      .bind(email)
      .first<Pick<UserRow, "id" | "company_id" | "email" | "email_verified" | "plan" | "is_admin">>();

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
          `INSERT INTO users (id, company_id, email, password_hash, email_verified, plan, auth_provider, google_sub, full_name, first_name, last_name)
           VALUES (?, ?, ?, ?, 1, 'free', 'google', ?, ?, ?, ?)`
        ).bind(userId, companyId, email, passwordHash, googleSub, name ?? null, names.first, names.last),
      ]);

      user = { id: userId, company_id: companyId, email, email_verified: 1, plan: "free", is_admin: 0 };
    }
  }

  // Prénom, nom et photo Google : complétés seulement s'ils sont vides (ne remplace rien de saisi par la personne).
  await env.DB.prepare(
    `UPDATE users SET first_name = COALESCE(first_name, ?), last_name = COALESCE(last_name, ?) WHERE id = ?`
  )
    .bind(names.first, names.last, user.id)
    .run();
  await importGooglePicture(env, user.id, typeof payload.picture === "string" ? payload.picture : undefined);

  const accessToken = await signAccessToken(env, { sub: user.id, companyId: user.company_id, plan: user.plan, isAdmin: user.is_admin === 1 });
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
