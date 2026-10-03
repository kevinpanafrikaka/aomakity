import type { Env } from "./types";

async function hashPrompt(prompt: string): Promise<string> {
  const data = new TextEncoder().encode(prompt);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface CachedResponse {
  response: string;
  model: string;
}

// Cache par hash du prompt exact — évite de repayer si le même contenu (même texte à résumer/classifier) repasse deux fois.
// 03/10/2026 : les réponses écrites par Llama sont ignorées (et remplacées par la première réponse d'un meilleur modèle).
// Sans cela, une réponse de Llama refusée par le contrôle anti-invention restait servie à chaque nouvel essai de la file,
// ce qui empêchait DeepSeek (passé en premier ce jour-là) de retenter ces AO.
export async function getCached(env: Env, prompt: string): Promise<CachedResponse | null> {
  const hash = await hashPrompt(prompt);
  const row = await env.DB.prepare("SELECT response, model FROM ai_cache WHERE prompt_hash = ? AND model NOT LIKE '%llama%'")
    .bind(hash)
    .first<CachedResponse>();
  return row ?? null;
}

export async function setCached(env: Env, prompt: string, response: string, model: string): Promise<void> {
  const hash = await hashPrompt(prompt);
  await env.DB.prepare(
    `INSERT INTO ai_cache (id, prompt_hash, response, model) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET response = excluded.response, model = excluded.model WHERE ai_cache.model LIKE '%llama%'`
  )
    .bind(hash, hash, response, model)
    .run();
}
