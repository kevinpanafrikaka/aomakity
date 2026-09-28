import type { Env } from "./types";

// Access-Control-Allow-Origin ne peut pas être "*" avec Allow-Credentials:true — d'où une
// liste d'origines autorisées (séparées par des virgules dans ALLOWED_ORIGINS), reflétée
// dynamiquement selon l'Origin de la requête plutôt qu'une seule valeur figée. Nécessaire
// depuis l'ajout du frontend (26/09/2026) : prod ET localhost:5173 (dev Vite) coexistent.
function allowedOrigins(env: Env): string[] {
  return env.ALLOWED_ORIGINS.split(",").map((o) => o.trim());
}

function resolveOrigin(request: Request, env: Env): string {
  const origin = request.headers.get("Origin");
  const allowed = allowedOrigins(env);
  return origin && allowed.includes(origin) ? origin : (allowed[0] as string);
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": resolveOrigin(request, env),
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  };
}

export function handlePreflight(request: Request, env: Env): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request, env) });
}

export function withCors(response: Response, request: Request, env: Env): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders(request, env))) {
    headers.set(key, value);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
