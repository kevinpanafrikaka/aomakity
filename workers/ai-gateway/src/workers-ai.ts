import type { AiResult, Env } from "./types";

// Modèle hébergé directement par Cloudflare (binding natif `env.AI`, pas d'appel HTTP
// externe, pas de clé à gérer), gratuit sur le plan Workers Free (vérifié 2026-09-23 via
// /_debug_ai : les modèles DeepSeek flash/pro exigent le plan payant ; le seul DeepSeek
// gratuit est un modèle "reasoning" qui pollue sa sortie de balises <think>...</think>,
// inadapté à un résumé propre). Fournisseur prioritaire — gratuit jusqu'à 10 000
// Neurons/jour, même facturation que le reste du compte Makony. En cas d'échec (quota
// épuisé, panne...), index.ts bascule sur callDeepseek (deepseek.ts) comme filet de sécurité.
const MODEL = "@cf/meta/llama-3.1-8b-instruct-fp8";

export async function callWorkersAI(env: Env, prompt: string, maxTokens = 1024): Promise<AiResult> {
  // Les modèles Workers AI ne renvoient pas tous la même forme : certains { response, usage },
  // d'autres (format OpenAI) { choices: [{ message: { content } }] } — on gère les deux.
  // max_tokens explicite : sans lui, le défaut du modèle (bas, ~256) tronque la réponse JSON
  // en plein milieu (souvent juste après "buyer") — parseResponse (côté appelant) échoue alors
  // à parser et renvoie tout à null, y compris des champs que le modèle avait correctement
  // déterminés avant d'être coupé. Découvert le 28/09/2026 en testant le backfill région sur
  // un vrai tender ARMP (src_armp_30009) dont la réponse s'arrêtait juste avant le "}" final.
  const raw = (await env.AI.run(MODEL, {
    messages: [{ role: "user", content: prompt }],
    max_tokens: maxTokens,
  })) as {
    response?: string;
    choices?: { message: { content: string } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
  };

  const text = raw.response ?? raw.choices?.[0]?.message.content ?? "";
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
