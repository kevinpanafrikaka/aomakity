// Renfort de ai-gateway (Makony) hébergé sur le compte Cloudflare Efficience Globale : le quota
// gratuit de Workers AI (10 000 neurons/jour) est par compte, donc ce worker en fournit un
// second quand celui de Makony est épuisé. Volontairement minimal et sans état : pas de D1,
// pas de R2, pas de cache — le journal d'usage et le cache restent dans ai-gateway (Makony).
// Appelé en HTTPS (pas de service binding entre comptes), protégé par un secret partagé.

interface Env {
  AI: Ai;
  SHARED_SECRET: string;
}

const TEXT_MODEL = "@cf/meta/llama-3.1-8b-instruct-fp8";
const VISION_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";

// Même garde-fou que ai-gateway (Makony).
const MAX_PROMPT_LENGTH = 20000;
// Une page PNG rendue à scale 2 fait quelques centaines de Ko — 8 Mo (en base64) est déjà
// très au-dessus du besoin réel.
const MAX_IMAGE_BASE64_LENGTH = 8_000_000;

// Comparaison en temps constant pour ne pas fuiter le secret par le temps de réponse.
async function isAuthorized(request: Request, env: Env): Promise<boolean> {
  const given = request.headers.get("Authorization") ?? "";
  const expected = `Bearer ${env.SHARED_SECRET}`;
  if (!env.SHARED_SECRET) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(given)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const av = new Uint8Array(a);
  const bv = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < av.length; i++) diff |= av[i]! ^ bv[i]!;
  return diff === 0;
}

function error(code: string, message: string, status: number): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

async function generate(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { prompt?: string } | null;
  if (!body?.prompt) return error("bad_request", "prompt requis", 400);
  if (body.prompt.length > MAX_PROMPT_LENGTH) return error("prompt_too_long", "prompt trop long", 400);

  try {
    const raw = (await env.AI.run(TEXT_MODEL, {
      messages: [{ role: "user", content: body.prompt }],
      max_tokens: 1024,
    })) as {
      response?: string;
      usage?: { prompt_tokens: number; completion_tokens: number };
    };
    if (!raw.response) return error("empty_response", "Réponse Workers AI vide", 502);
    return Response.json({
      text: raw.response,
      model: TEXT_MODEL,
      promptTokens: raw.usage?.prompt_tokens ?? null,
      completionTokens: raw.usage?.completion_tokens ?? null,
    });
  } catch (err) {
    return error("upstream_error", String(err), 502);
  }
}

async function ocrImage(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { imageBase64?: string } | null;
  if (!body?.imageBase64) return error("bad_request", "imageBase64 requis", 400);
  if (body.imageBase64.length > MAX_IMAGE_BASE64_LENGTH) return error("image_too_large", "image trop grande", 400);

  try {
    // Même format d'entrée et même prompt que ai-gateway/src/ocr-image.ts : ce modèle prend
    // l'image en tableau d'octets.
    const bytes = Uint8Array.from(atob(body.imageBase64), (c) => c.charCodeAt(0));
    const result = (await env.AI.run(VISION_MODEL as never, {
      image: [...bytes],
      prompt:
        "Transcris intégralement et fidèlement tout le texte visible dans cette image, dans l'ordre de lecture naturel. Ne décris pas l'image, ne résume pas — reproduis le texte tel quel.",
      max_tokens: 2048,
    } as never)) as { response?: string };
    return Response.json({ text: result.response ?? "", model: VISION_MODEL });
  } catch (err) {
    return error("upstream_error", String(err), 502);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Aucune route publique, pas même un health check anonyme.
    if (!(await isAuthorized(request, env))) return error("unauthorized", "Non autorisé", 401);

    if (request.method === "GET" && url.pathname === "/health") return Response.json({ ok: true });
    if (request.method === "POST" && url.pathname === "/generate") return generate(request, env);
    if (request.method === "POST" && url.pathname === "/ocr-image") return ocrImage(request, env);
    return error("not_found", "Route inconnue", 404);
  },
};
