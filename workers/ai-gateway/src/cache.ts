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

// Cache par hash du prompt exact — évite de repayer NVIDIA si le même contenu (même
// texte à résumer/classifier) repasse deux fois.
export async function getCached(env: Env, prompt: string): Promise<CachedResponse | null> {
  const hash = await hashPrompt(prompt);
  const row = await env.DB.prepare("SELECT response, model FROM ai_cache WHERE prompt_hash = ?")
    .bind(hash)
    .first<CachedResponse>();
  return row ?? null;
}

export async function setCached(env: Env, prompt: string, response: string, model: string): Promise<void> {
  const hash = await hashPrompt(prompt);
  await env.DB.prepare(
    "INSERT OR IGNORE INTO ai_cache (id, prompt_hash, response, model) VALUES (?, ?, ?, ?)"
  )
    .bind(hash, hash, response, model)
    .run();
}
