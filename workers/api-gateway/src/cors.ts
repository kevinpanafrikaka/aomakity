import type { Env } from "./types";

// Access-Control-Allow-Origin ne peut pas être "*" avec Allow-Credentials:true — d'où une
// liste d'origines autorisées (séparées par des virgules dans ALLOWED_ORIGINS), reflétée
// dynamiquement selon l'Origin de la requête plutôt qu'une seule valeur figée. Nécessaire
// depuis l'ajout du frontend (26/09/2026) : prod ET localhost:5173 (dev Vite) coexistent.
function allowedOrigins(env: Env): string[] {
  return env.ALLOWED_ORIGINS.split(",").map((o) => o.trim());
}

// Une requête qui modifie des données et vient d'une page d'un AUTRE site est refusée : les cookies de session sont envoyés
// en cross-site (SameSite=None) et les workers lisent le corps JSON sans regarder le Content-Type, donc un formulaire
// « text/plain » hébergé ailleurs pourrait agir au nom d'une personne connectée. Les navigateurs envoient toujours Origin sur
// ces requêtes ; les appels de serveur à serveur (webhook de paiement) n'en envoient pas et passent.
export function isForbiddenOrigin(request: Request, env: Env): boolean {
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") return false;
  const origin = request.headers.get("Origin");
  return origin !== null && !allowedOrigins(env).includes(origin);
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
