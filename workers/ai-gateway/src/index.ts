import type { Env } from "./types";
import { getCached, setCached } from "./cache";
import { callWorkersAI } from "./workers-ai";
import { callDeepseek } from "./deepseek";
import { logUsage } from "./usage";
import { extractPdfText } from "./extract-pdf";
import { ocrImage } from "./ocr-image";
import { parseJsonBody } from "./parse-json";

interface GenerateRequest {
  prompt: string;
  caller: string; // nom du worker appelant (pour ai_usage.caller) — ex: "enrichment"
}

interface ExtractPdfRequest {
  pdfKey: string;
}

interface OcrImageRequest {
  imageBase64: string;
}

// Garde-fou anti-emballement de coût : un prompt légitime (résumé/classification d'un
// AO) ne devrait jamais approcher cette taille ; au-delà, c'est un bug (ou un abus).
const MAX_PROMPT_LENGTH = 20000;

function isAuthorized(request: Request, env: Env): boolean {
  return request.headers.get("Authorization") === `Bearer ${env.INTERNAL_SECRET}`;
}

async function handleGenerate(request: Request, env: Env): Promise<Response> {
  const parsed = await parseJsonBody<GenerateRequest>(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;
  if (!body.prompt || !body.caller) {
    return Response.json(
      { ok: false, error: { code: "bad_request", message: "prompt et caller requis" } },
      { status: 400 }
    );
  }
  if (body.prompt.length > MAX_PROMPT_LENGTH) {
    return Response.json(
      { ok: false, error: { code: "prompt_too_long", message: `prompt limité à ${MAX_PROMPT_LENGTH} caractères` } },
      { status: 400 }
    );
  }

  const cached = await getCached(env, body.prompt);
  if (cached) {
    await logUsage(env, body.caller, cached.model, true);
    return Response.json({ text: cached.response, cached: true });
  }

  // Workers AI (gratuit, même compte Cloudflare) en priorité ; DeepSeek officiel
  // (payant, compte séparé) uniquement si le premier échoue.
  let result;
  let primaryErr: unknown;
  try {
    result = await callWorkersAI(env, body.prompt);
  } catch (err) {
    primaryErr = err;
    try {
      result = await callDeepseek(env, body.prompt);
    } catch (fallbackErr) {
      return Response.json(
        {
          ok: false,
          error: {
            code: "upstream_error",
            message: `Workers AI: ${String(primaryErr)} — DeepSeek: ${String(fallbackErr)}`,
          },
        },
        { status: 502 }
      );
    }
  }

  // Ne jamais mettre en cache une réponse vide : ai_cache n'écrase jamais une entrée
  // existante (INSERT OR IGNORE), donc une seule réponse vide mise en cache par erreur
  // bloquerait ce prompt exact pour toujours, même une fois la vraie cause corrigée.
  if (result.text.trim()) {
    await setCached(env, body.prompt, result.text, result.model);
  }
  await logUsage(env, body.caller, result.model, false, result.promptTokens, result.completionTokens);
  return Response.json({ text: result.text, cached: false, fallback: primaryErr !== undefined });
}

async function handleExtractPdf(request: Request, env: Env): Promise<Response> {
  const parsed = await parseJsonBody<ExtractPdfRequest>(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;
  if (!body.pdfKey) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "pdfKey requis" } }, { status: 400 });
  }

  try {
    const text = await extractPdfText(env, body.pdfKey);
    return Response.json({ text });
  } catch (err) {
    return Response.json(
      { ok: false, error: { code: "extract_error", message: String(err) } },
      { status: 502 }
    );
  }
}

async function handleOcrImage(request: Request, env: Env): Promise<Response> {
  const parsed = await parseJsonBody<OcrImageRequest>(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;
  if (!body.imageBase64) {
    return Response.json(
      { ok: false, error: { code: "bad_request", message: "imageBase64 requis" } },
      { status: 400 }
    );
  }

  try {
    const text = await ocrImage(env, body.imageBase64);
    return Response.json({ text });
  } catch (err) {
    return Response.json({ ok: false, error: { code: "ocr_error", message: String(err) } }, { status: 502 });
  }
}

// Routes internes, pensées pour être appelées via Service Binding par extractor,
// enrichment, ocr — reste volontairement générique (ne connaît rien du métier "appels
// d'offres"), c'est à l'appelant de construire le prompt exact.
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // ai-gateway est le seul détenteur des accès IA — un accès non protégé exposerait
    // le crédit/quota IA à n'importe qui trouvant l'URL publique du worker.
    if (request.method === "POST" && !isAuthorized(request, env)) {
      return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
    }

    if (request.method === "POST" && url.pathname === "/generate") {
      return handleGenerate(request, env);
    }
    if (request.method === "POST" && url.pathname === "/extract-pdf") {
      return handleExtractPdf(request, env);
    }
    if (request.method === "POST" && url.pathname === "/ocr-image") {
      return handleOcrImage(request, env);
    }
    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },
};
