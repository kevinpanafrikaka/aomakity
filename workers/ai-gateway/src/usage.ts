import type { Env } from "./types";

export async function logUsage(
  env: Env,
  caller: string,
  model: string,
  cached: boolean,
  promptTokens: number | null = null,
  completionTokens: number | null = null
): Promise<void> {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO ai_usage (id, caller, model, cached, prompt_tokens, completion_tokens) VALUES (?, ?, ?, ?, ?, ?)"
  )
    .bind(id, caller, model, cached ? 1 : 0, promptTokens, completionTokens)
    .run();
}
