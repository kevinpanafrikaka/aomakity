import { jwtVerify } from "jose";
import type { AuthedUser, Env } from "./types";

const ACCESS_TOKEN_COOKIE = "makony_access_token";

function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  const match = header.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : null;
}

// Authentification optionnelle — liste/détail/PDF restent accessibles sans compte
// (vitrine publique), seules save/favorites/export exigent un utilisateur authentifié.
export async function authenticate(request: Request, env: Env): Promise<AuthedUser | null> {
  const token = getCookie(request, ACCESS_TOKEN_COOKIE);
  if (!token) return null;

  try {
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);
    return {
      userId: payload.sub as string,
      companyId: payload.companyId as string,
      plan: payload.plan as AuthedUser["plan"],
    };
  } catch {
    return null;
  }
}
