export interface Env {
  DB: D1Database;
  AI: Ai;
  PDFS: R2Bucket;
  DEEPSEEK_API_KEY: string;
  INTERNAL_SECRET: string;
}

// Forme commune renvoyée par chaque fournisseur (Workers AI ou DeepSeek officiel),
// pour que index.ts puisse traiter les deux de façon interchangeable.
export interface AiResult {
  text: string;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
}
