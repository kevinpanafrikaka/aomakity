import { SignJWT, jwtVerify } from "jose";
import type { Env } from "./types";

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

export interface AccessTokenPayload {
  sub: string;
  companyId: string;
  plan: "free" | "pro" | "entreprise";
}

export async function signAccessToken(env: Env, payload: AccessTokenPayload): Promise<string> {
  const secret = new TextEncoder().encode(env.JWT_SECRET);
  return new SignJWT({ companyId: payload.companyId, plan: payload.plan })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(secret);
}

export async function verifyAccessToken(env: Env, token: string): Promise<AccessTokenPayload | null> {
  try {
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);
    return { sub: payload.sub as string, companyId: payload.companyId as string, plan: payload.plan as AccessTokenPayload["plan"] };
  } catch {
    return null;
  }
}
