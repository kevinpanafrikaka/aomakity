import type { AiResult, Env } from "./types";

// Filet de sécurité si callWorkersAI (workers-ai.ts) échoue — même modèle DeepSeek-flash,
// mais via le compte DeepSeek officiel payant plutôt que le binding Cloudflare gratuit.
const ENDPOINT = "https://api.deepseek.com/v1/chat/completions";
const MODEL = "deepseek-flash";

export async function callDeepseek(env: Env, prompt: string): Promise<AiResult> {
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
      // Même garde-fou que workers-ai.ts contre une réponse JSON tronquée — voir son
      // commentaire pour le cas réel qui a révélé le problème.
      max_tokens: 1024,
    }),
    signal: AbortSignal.timeout(20000),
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
