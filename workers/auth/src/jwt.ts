import { SignJWT } from "jose";
import type { Env } from "./types";

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

export interface AccessTokenPayload {
  sub: string;
  companyId: string;
  plan: "free" | "pro" | "entreprise";
  // Version admin (10/10/2026) : remplace le secret partagé ADMIN_SECRET — porté dans le jeton comme `plan`,
  // donc revérifié à chaque renouvellement (15 min), pas besoin d'un aller-retour en base à chaque requête admin.
  isAdmin: boolean;
}

export async function signAccessToken(env: Env, payload: AccessTokenPayload): Promise<string> {
  const secret = new TextEncoder().encode(env.JWT_SECRET);
  return new SignJWT({ companyId: payload.companyId, plan: payload.plan, isAdmin: payload.isAdmin })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(secret);
}
