import type { Env, UserRow, VerifyCodeRequest } from "./types";
import { hashToken } from "./tokens";
import { getCookie, ACCESS_TOKEN_COOKIE } from "./cookies";
import { verifyAccessToken } from "./jwt";

// Volontairement bas : un code à 6 chiffres n'a que 1 million de combinaisons, contrairement
// à l'ancien jeton de lien (256 bits) — voir migrations/009-email-verification-code.sql.
const MAX_ATTEMPTS = 5;

export async function verifyCode(env: Env, request: Request, body: VerifyCodeRequest): Promise<Response> {
  // Identifie l'utilisateur via son cookie de session (même raisonnement que
  // resend-verification.ts) — register.ts connecte déjà l'utilisateur avant vérification.
  const token = getCookie(request, ACCESS_TOKEN_COOKIE);
  if (!token) {
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
  }

  const payload = await verifyAccessToken(env, token);
  if (!payload) {
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
  }

  const user = await env.DB.prepare(
    `SELECT id, email_verified, verification_code_hash, verification_code_expires_at, verification_code_attempts
     FROM users WHERE id = ?`
  )
    .bind(payload.sub)
    .first<
      Pick<UserRow, "id" | "email_verified" | "verification_code_hash" | "verification_code_expires_at" | "verification_code_attempts">
    >();

  if (!user) {
    return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
  }
  if (user.email_verified) {
    return Response.json({ ok: true, alreadyVerified: true });
  }

  if (!user.verification_code_hash || !user.verification_code_expires_at) {
    return Response.json(
      { ok: false, error: { code: "no_code", message: "Aucun code en attente — demande un renvoi" } },
      { status: 400 }
    );
  }

  if (new Date(user.verification_code_expires_at).getTime() < Date.now()) {
    return Response.json(
      { ok: false, error: { code: "expired", message: "Ce code a expiré — demande un nouveau code" } },
      { status: 400 }
    );
  }

  if (user.verification_code_attempts >= MAX_ATTEMPTS) {
    return Response.json(
      { ok: false, error: { code: "too_many_attempts", message: "Trop de tentatives — demande un nouveau code" } },
      { status: 429 }
    );
  }

  const submittedHash = await hashToken(body.code.trim());
  if (submittedHash !== user.verification_code_hash) {
    await env.DB.prepare(`UPDATE users SET verification_code_attempts = verification_code_attempts + 1 WHERE id = ?`)
      .bind(user.id)
      .run();
    return Response.json({ ok: false, error: { code: "invalid_code", message: "Code incorrect" } }, { status: 400 });
  }

  await env.DB.prepare(
    `UPDATE users
     SET email_verified = 1, verification_code_hash = NULL, verification_code_expires_at = NULL, verification_code_attempts = 0
     WHERE id = ?`
  )
    .bind(user.id)
    .run();

  return Response.json({ ok: true, alreadyVerified: false });
}
