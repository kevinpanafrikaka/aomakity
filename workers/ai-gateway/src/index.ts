import type { Env } from "./types";
import { getCached, setCached } from "./cache";
import { callWorkersAI } from "./workers-ai";
import { callDeepseek, callDeepseekOcr } from "./deepseek";
import { logUsage } from "./usage";
import { DEEPSEEK_DAILY_NEURONS, deepseekNeuronsToday } from "./neuron-budget";
import { extractPdfText } from "./extract-pdf";
import { ocrImage } from "./ocr-image";
import { isPlausibleExtractedText } from "./text-sanity";
import { callRemoteGenerate, callRemoteOcr, remoteConfigured } from "./remote";
import { parseJsonBody } from "./parse-json";
import { listAdminUsage } from "./admin";

interface GenerateRequest {
  prompt: string;
  // Longueur maximale de la réponse (jetons), 1024 par défaut. Les résumés détaillés (JSON de ~1 500 jetons) étaient coupés en plein
  // milieu à 1024 (10 réponses sur 39 au comparatif du 01/10/2026) : ils demandent 2048.
  maxTokens?: number;
  caller: string; // nom du worker appelant (pour ai_usage.caller) — ex: "enrichment"
  // true : essayer DeepSeek avant Workers AI (tâches de rédaction où Llama 3.1 8B écrit mal, ex. le texte accrocheur des cartes). Repli sur la chaîne habituelle si DeepSeek échoue.
  preferDeepseek?: boolean;
}

interface ExtractPdfRequest {
  pdfKey: string;
}

interface OcrImageRequest {
  imageBase64: string;
  // Seulement ces deux types sont acceptés (jamais recopié tel quel dans une data URL).
  mime?: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
}

// Garde-fou anti-emballement de coût : un prompt légitime (résumé/classification d'un
// AO) ne devrait jamais approcher cette taille ; au-delà, c'est un bug (ou un abus).
const MAX_PROMPT_LENGTH = 20000;

// Au-delà (≈ 190 Ko d'image), l'OCR local est sauté (voir handleOcrImage).
const LOCAL_OCR_MAX_BASE64 = 250_000;

// Garde explicite sur INTERNAL_SECRET (05/10/2026, audit) : sans elle, un secret non posé (undefined) aurait
// laissé passer l'en-tête littéral "Bearer undefined" — ouvrant /generate et /ocr-image (coût IA) à n'importe qui.
function isAuthorized(request: Request, env: Env): boolean {
  return !!env.INTERNAL_SECRET && request.headers.get("Authorization") === `Bearer ${env.INTERNAL_SECRET}`;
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

  const maxTokens = Math.min(Math.max(Math.floor(body.maxTokens ?? 1024), 256), 2048);
  const cached = await getCached(env, body.prompt);
  if (cached) {
    await logUsage(env, body.caller, cached.model, true);
    return Response.json({ text: cached.response, cached: true });
  }

  let result;
  const errors: string[] = [];
  if (body.preferDeepseek && env.DEEPSEEK_API_KEY) {
    try {
      result = await callDeepseek(env, body.prompt, maxTokens);
    } catch (err) {
      errors.push(`DeepSeek: ${String(err)}`);
    }
  }
  // Ordre (03/10/2026) : DeepSeek V4 Flash sur Workers AI (même compte, plan payant) -> DeepSeek officiel (autre compte)
  // -> Llama 3.1 8B sur Workers AI (gratuit, qualité moindre) -> Llama du renfort Efficience Globale (le conteneur Gemma a été supprimé le 03/10/2026).
  // Plafond quotidien en neurones : au-delà, on passe au fournisseur suivant au lieu de faire facturer Cloudflare (neuron-budget.ts).
  const neuronsUsed = result ? 0 : await deepseekNeuronsToday(env).catch(() => 0);
  if (!result && neuronsUsed >= DEEPSEEK_DAILY_NEURONS) errors.push(`Workers AI DeepSeek non appelé : plafond du jour atteint (${Math.round(neuronsUsed)} neurones sur ${DEEPSEEK_DAILY_NEURONS})`);
  if (!result && neuronsUsed < DEEPSEEK_DAILY_NEURONS) try {
    result = await callWorkersAI(env, body.prompt, maxTokens, "deepseek");
  } catch (err) {
    errors.push(`Workers AI DeepSeek: ${String(err)}`);
    // Trace de la cause : sans elle, on ne peut pas distinguer un quota épuisé (AiError 4006) d'une autre panne.
    console.log(JSON.stringify({ level: "log", worker: "ai-gateway", message: `Workers AI DeepSeek échoué : ${String(err).slice(0, 200)}` }));
  }
  if (!result && !body.preferDeepseek) {
    try {
      result = await callDeepseek(env, body.prompt, maxTokens);
    } catch (err) {
      errors.push(`DeepSeek: ${String(err)}`);
    }
  }
  if (!result) try {
    result = await callWorkersAI(env, body.prompt, maxTokens, "llama");
  } catch (err) {
    errors.push(`Workers AI Llama: ${String(err)}`);
  }
  if (!result && remoteConfigured(env)) {
    try {
      result = await callRemoteGenerate(env, body.prompt);
    } catch (err) {
      errors.push(`Renfort EF: ${String(err)}`);
    }
  }
  if (!result) {
    return Response.json(
      { ok: false, error: { code: "upstream_error", message: errors.join(" — ") } },
      { status: 502 }
    );
  }

  // Ne jamais mettre en cache une réponse vide : ai_cache n'écrase jamais une entrée
  // existante (INSERT OR IGNORE), donc une seule réponse vide mise en cache par erreur
  // bloquerait ce prompt exact pour toujours, même une fois la vraie cause corrigée.
  if (result.text.trim()) {
    await setCached(env, body.prompt, result.text, result.model);
  }
  await logUsage(env, body.caller, result.model, false, result.promptTokens, result.completionTokens);
  return Response.json({ text: result.text, cached: false, fallback: errors.length > 0 });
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

  // Ordre : Workers AI local, puis le renfort Efficience Globale, puis DeepSeek (payant, compte séparé).
  // L'OCR par modèle vision est le plus gros consommateur du quota gratuit.
  const errors: string[] = [];
  // Les grandes images (pages scannées) ne passent pas par le modèle local : il exige le contenu en tableau d'octets, et
  // ce décodage dépassait la limite CPU du plan Free (« exceeded CPU time limit », 30/09/2026) avant même l'appel.
  // DeepSeek reçoit la data URL telle quelle, sans décodage.
  if (body.imageBase64.length <= LOCAL_OCR_MAX_BASE64) {
    try {
      const text = await ocrImage(env, body.imageBase64);
      if (isPlausibleExtractedText(text)) return Response.json({ text });
      errors.push("Workers AI: réponse rejetée (lien markdown seul, probable hallucination)");
    } catch (err) {
      errors.push(`Workers AI: ${String(err).slice(0, 200)}`);
    }
  }

  if (remoteConfigured(env)) {
    try {
      const text = await callRemoteOcr(env, body.imageBase64);
      if (isPlausibleExtractedText(text)) return Response.json({ text, fallback: true });
      errors.push("Renfort EF: réponse rejetée (lien markdown seul, probable hallucination)");
    } catch (err) {
      errors.push(`Renfort EF: ${String(err).slice(0, 200)}`);
    }
  }

  try {
    const result = await callDeepseekOcr(env, body.imageBase64, (["image/jpeg", "image/webp", "image/gif"].includes(body.mime ?? "") ? body.mime : "image/png") as "image/png" | "image/jpeg" | "image/webp" | "image/gif");
    if (isPlausibleExtractedText(result.text)) {
      await logUsage(env, "ocr", `${result.model}@ocr`, false, result.promptTokens, result.completionTokens);
      return Response.json({ text: result.text, fallback: true });
    }
    errors.push("DeepSeek: réponse rejetée (lien markdown seul, probable hallucination)");
  } catch (err) {
    errors.push(`DeepSeek: ${String(err).slice(0, 200)}`);
  }

  return Response.json({ ok: false, error: { code: "ocr_error", message: errors.join(" | ") } }, { status: 502 });
}

// Routes internes, pensées pour être appelées via Service Binding par extractor,
// enrichment, ocr — reste volontairement générique (ne connaît rien du métier "appels
// d'offres"), c'est à l'appelant de construire le prompt exact.
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Onglet admin « Coût IA » — api-gateway a déjà vérifié l'admin en amont (voir admin-guard.ts), comme pour
    // /sources de collector : pas de contrôle supplémentaire ici.
    if (request.method === "GET" && url.pathname === "/admin/usage") {
      return listAdminUsage(env);
    }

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
