import type { AiResult, Env } from "./types";

// Dernier recours de /generate : le conteneur Gemma 4 E4B (workers/summarizer). Réveil + chargement du modèle + lecture du prompt :
// d'une à cinq minutes ; le worker summarizer attend jusqu'à 290 s. Appelé seulement quand Workers AI, le renfort Efficience Globale
// et DeepSeek ont tous échoué.
export async function callSummarizer(env: Env, prompt: string, maxTokens = 1024): Promise<AiResult> {
  if (!env.SUMMARIZER || !env.SUMMARIZER_SECRET) throw new Error("conteneur non configuré");
  const response = await env.SUMMARIZER.fetch("https://summarizer/generate", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.SUMMARIZER_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, maxTokens }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} — ${(await response.text().catch(() => "")).slice(0, 200)}`);
  const data = await response.json<{ ok: boolean; text?: string; model?: string; promptTokens?: number | null; completionTokens?: number | null }>();
  if (!data.ok || !data.text?.trim()) throw new Error("réponse vide");
  return { text: data.text, model: `${data.model ?? "gemma"}@container`, promptTokens: data.promptTokens ?? null, completionTokens: data.completionTokens ?? null };
}
