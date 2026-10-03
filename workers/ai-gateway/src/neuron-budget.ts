import type { Env } from "./types";

// Plafond quotidien de DeepSeek V4 Flash sur Workers AI (03/10/2026, demande de Kevin : « ne pas être facturé par Cloudflare »).
// Workers AI offre 10 000 neurones gratuits par jour (remise à zéro à 00:00 UTC), partagés avec Llama et la lecture d'images ;
// au-delà, 0,011 $ les 1 000 neurones. Cloudflare n'a pas de plafond de dépense : on le fait ici. Quand le budget du jour est
// atteint, /generate passe au fournisseur suivant (DeepSeek officiel, prépayé : son solde est un plafond naturel), puis à Llama.
// Conversion exacte (vérifiée le 03/10/2026 : 23 jetons en entrée + 17 en sortie = 2,96 neurones, comme renvoyé par l'API) :
// 40 000 neurones par million de jetons en entrée, 120 000 par million en sortie.
export const DEEPSEEK_DAILY_NEURONS = 6000; // le reste du quota gratuit (10 000) est laissé à Llama et à l'OCR
const NEURONS_PER_INPUT_TOKEN = 0.04;
const NEURONS_PER_OUTPUT_TOKEN = 0.12;

export async function deepseekNeuronsToday(env: Env): Promise<number> {
  const row = await env.DB.prepare(
    `SELECT COALESCE(SUM(prompt_tokens), 0) AS inp, COALESCE(SUM(completion_tokens), 0) AS outp
       FROM ai_usage WHERE model LIKE '@cf/deepseek-ai/deepseek-v4%' AND cached = 0 AND date(created_at) = date('now')`
  ).first<{ inp: number; outp: number }>();
  return (row?.inp ?? 0) * NEURONS_PER_INPUT_TOKEN + (row?.outp ?? 0) * NEURONS_PER_OUTPUT_TOKEN;
}
