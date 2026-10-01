import type { AiResult, Env } from "./types";

// Filet de sécurité si callWorkersAI (workers-ai.ts) échoue — même modèle DeepSeek-flash,
// mais via le compte DeepSeek officiel payant plutôt que le binding Cloudflare gratuit.
const ENDPOINT = "https://api.deepseek.com/v1/chat/completions";
const MODEL = "deepseek-flash";

export async function callDeepseek(env: Env, prompt: string, maxTokens = 1024): Promise<AiResult> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      // deepseek-flash raisonne par défaut (« thinking » activé) : sur un prompt un peu long, les 1 024 jetons partaient dans
      // reasoning_content et la réponse revenait vide, donc ce filet de sécurité échouait (constaté le 01/10/2026 : 20 échecs sur 20 avec le
      // prompt des résumés détaillés, alors que le même prompt passe en 3 s une fois le raisonnement désactivé). Doc DeepSeek : thinking.type = disabled.
      thinking: { type: "disabled" },
      // Même garde-fou que workers-ai.ts contre une réponse JSON tronquée — voir son
      // commentaire pour le cas réel qui a révélé le problème.
      max_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(maxTokens > 1024 ? 60000 : 20000),
  });

  if (!response.ok) {
    throw new Error(`Échec de l'appel DeepSeek : HTTP ${response.status} — ${await response.text()}`);
  }

  const data = await response.json<{
    choices: { message: { content: string } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
    model?: string;
  }>();

  const text = data.choices[0]?.message.content ?? "";
  if (!text.trim()) {
    // Vu en pratique le 28/09/2026 : DeepSeek répond parfois HTTP 200 avec un tableau
    // choices vide (filtrage de contenu, throttling silencieux...) sans jamais lever
    // d'erreur HTTP — sans ce garde-fou, l'appelant traite ça comme un succès et met en
    // cache une réponse vide pour toujours (ai_cache n'écrase jamais une entrée existante).
    throw new Error("Réponse DeepSeek vide (choices vide ou content vide)");
  }
  return {
    text,
    model: data.model ?? MODEL,
    promptTokens: data.usage?.prompt_tokens ?? null,
    completionTokens: data.usage?.completion_tokens ?? null,
  };
}

const OCR_PROMPT =
  "Transcris intégralement et fidèlement tout le texte visible dans cette image, dans l'ordre de lecture naturel. Ne décris pas l'image, ne résume pas : reproduis le texte tel quel.";

// OCR par le modèle vision de DeepSeek : dernier recours quand Workers AI (quota) et le renfort
// Efficience Globale (licence Meta non acceptée sur ce compte) ne peuvent pas lire l'image.
// La doc officielle (api-docs.deepseek.com, vérifiée le 29/09/2026) indique que deepseek-flash accepte
// des images en contenu "image_url" (URL ou data URL base64 : JPEG, PNG, GIF, WebP).
export async function callDeepseekOcr(
  env: Env,
  imageBase64: string,
  mime: "image/png" | "image/jpeg" | "image/webp" | "image/gif" = "image/png"
): Promise<{ text: string; model: string; promptTokens: number | null; completionTokens: number | null }> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: OCR_PROMPT },
            { type: "image_url", image_url: { url: `data:${mime};base64,${imageBase64}` } },
          ],
        },
      ],
      temperature: 0,
      max_tokens: 2048,
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!response.ok) {
    throw new Error(`Échec de l'OCR DeepSeek : HTTP ${response.status} — ${(await response.text()).slice(0, 300)}`);
  }

  const data = await response.json<{
    choices: { message: { content: string } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
    model?: string;
  }>();

  return {
    text: data.choices[0]?.message.content ?? "",
    model: data.model ?? MODEL,
    promptTokens: data.usage?.prompt_tokens ?? null,
    completionTokens: data.usage?.completion_tokens ?? null,
  };
}
