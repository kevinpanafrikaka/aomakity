import type { Env } from "./types";

// Garde du conteneur Gemma (02/10/2026, demande de Kevin : « le rendre inactif jusqu'à ce que les quotas de Cloudflare et DeepSeek soient finis »).
// Le conteneur réserve 12 Gio de mémoire facturés tant qu'il est éveillé : il n'est appelé que si
//   1. l'interrupteur SUMMARIZER_ENABLED vaut "1" (désactivé par défaut, dans wrangler.toml [vars]) ;
//   2. les DEUX fournisseurs ont répondu par un épuisement réel : quota quotidien de Workers AI (AiError 4006) ET solde DeepSeek insuffisant
//      (HTTP 402) — pas une simple erreur passagère : dans ce cas le message est réessayé plus tard par la file d'attente ;
//   3. moins de DAILY_CAP tentatives ont déjà eu lieu aujourd'hui (≈ 2,5 centimes l'appel : plafond ≈ 7 $ par mois au pire).
export const DAILY_CAP = 10;

export function providersExhausted(errors: string[]): boolean {
  const workersAi = errors.some((e) => e.startsWith("Workers AI:") && /daily free allocation|4006/i.test(e));
  const deepseek = errors.some((e) => e.startsWith("DeepSeek:") && /HTTP 402|insufficient balance/i.test(e));
  return workersAi && deepseek;
}

export async function summarizerAllowed(env: Env, errors: string[]): Promise<{ allowed: boolean; reason: string }> {
  if (env.SUMMARIZER_ENABLED !== "1") return { allowed: false, reason: "conteneur désactivé (SUMMARIZER_ENABLED)" };
  if (!providersExhausted(errors)) return { allowed: false, reason: "quotas pas épuisés (erreur passagère : réessai plus tard)" };
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ai_usage WHERE model = 'summarizer@attempt' AND date(created_at) = date('now')`).first<{ n: number }>();
  if ((row?.n ?? 0) >= DAILY_CAP) return { allowed: false, reason: `plafond de ${DAILY_CAP} appels par jour atteint` };
  return { allowed: true, reason: "" };
}
