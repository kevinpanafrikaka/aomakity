import type { AiResult, Env } from "./types";

// Modèle hébergé directement par Cloudflare (binding natif `env.AI`, pas d'appel HTTP
// externe, pas de clé à gérer), gratuit sur le plan Workers Free (vérifié 2026-09-23 via
// /_debug_ai : les modèles DeepSeek flash/pro exigent le plan payant ; le seul DeepSeek
// gratuit est un modèle "reasoning" qui pollue sa sortie de balises <think>...</think>,
// inadapté à un résumé propre). Fournisseur prioritaire — gratuit jusqu'à 10 000
// Neurons/jour, même facturation que le reste du compte Makony. En cas d'échec (quota
// épuisé, panne...), index.ts bascule sur callDeepseek (deepseek.ts) comme filet de sécurité.
const MODEL = "@cf/meta/llama-3.1-8b-instruct-fp8";

export async function callWorkersAI(env: Env, prompt: string): Promise<AiResult> {
  // Les modèles Workers AI ne renvoient pas tous la même forme : certains { response, usage },
  // d'autres (format OpenAI) { choices: [{ message: { content } }] } — on gère les deux.
  const raw = (await env.AI.run(MODEL, {
    messages: [{ role: "user", content: prompt }],
    // Sans max_tokens explicite, Workers AI plafonne la sortie à ~256 tokens : les réponses
    // JSON d'enrichment (résumé + région + secteur) étaient coupées en plein milieu
    // (constaté le 28/09/2026 : résumés "{\"" ou JSON tronqué).
    max_tokens: 1024,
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
