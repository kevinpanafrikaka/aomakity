export const ACCESS_TOKEN_COOKIE = "makony_access_token";
export const REFRESH_TOKEN_COOKIE = "makony_refresh_token";

// SameSite=None (pas Lax) : le frontend (makony.paanahub.com / localhost:5173) et l'API
// (api-gateway.makony.workers.dev) sont deux domaines différents — un cookie Lax n'est
// jamais envoyé sur une requête fetch() cross-site, seulement sur une navigation top-level.
// None exige Secure (déjà présent) ; CORS a déjà Access-Control-Allow-Credentials:true.
export function buildSetCookie(name: string, value: string, maxAgeSeconds: number): string {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${maxAgeSeconds}`;
}

export function buildClearCookie(name: string): string {
  return `${name}=; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0`;
}

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  const match = header.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : null;
}
