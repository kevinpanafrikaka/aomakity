import type { AiResult, Env } from "./types";

// Modèles hébergés directement par Cloudflare (binding natif `env.AI`, pas d'appel HTTP externe, pas de clé à gérer).
// 03/10/2026 (décision de Kevin) : DeepSeek V4 Flash passe en premier, à la place de Llama 3.1 8B. Il exige le plan
// Workers Paid (0,44 $ / M jetons en entrée, 1,32 $ / M en sortie ; 10 000 neurones gratuits par jour, puis 0,011 $ les
// 1 000). Sa « réflexion » est activée par défaut et remplit `reasoning_content` au lieu de `content` : on la coupe avec
// `chat_template_kwargs: { thinking: false }` (testé le 03/10/2026 : réponse propre en 0,6 s ; `reasoning_effort: "none"`
// et `reasoning: { effort: "none" }` ne la coupaient PAS). Llama reste disponible comme repli gratuit (index.ts).
const DEEPSEEK_MODEL = "@cf/deepseek-ai/deepseek-v4-flash-0731";
const LLAMA_MODEL = "@cf/meta/llama-3.1-8b-instruct-fp8";

export async function callWorkersAI(env: Env, prompt: string, maxTokens = 1024, which: "deepseek" | "llama" = "deepseek"): Promise<AiResult> {
  const MODEL = which === "deepseek" ? DEEPSEEK_MODEL : LLAMA_MODEL;
  // Les modèles Workers AI ne renvoient pas tous la même forme : certains { response, usage },
  // d'autres (format OpenAI) { choices: [{ message: { content } }] } — on gère les deux.
  // max_tokens explicite : sans lui, le défaut du modèle (bas, ~256) tronque la réponse JSON
  // en plein milieu (souvent juste après "buyer") — parseResponse (côté appelant) échoue alors
  // à parser et renvoie tout à null, y compris des champs que le modèle avait correctement
  // déterminés avant d'être coupé. Découvert le 28/09/2026 en testant le backfill région sur
  // un vrai tender ARMP (src_armp_30009) dont la réponse s'arrêtait juste avant le "}" final.
  const raw = (await env.AI.run(MODEL as never, {
    messages: [{ role: "user", content: prompt }],
    max_tokens: maxTokens,
    ...(which === "deepseek" ? { chat_template_kwargs: { thinking: false } } : {}),
  } as never)) as {
    response?: string;
    choices?: { message: { content: string } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
  };

  const text = (raw.response ?? raw.choices?.[0]?.message.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  if (!text) {
    throw new Error("Réponse Workers AI vide ou de forme inattendue");
  }

  return {
    text,
    model: MODEL,
    promptTokens: raw.usage?.prompt_tokens ?? null,
    completionTokens: raw.usage?.completion_tokens ?? null,
  };
}
