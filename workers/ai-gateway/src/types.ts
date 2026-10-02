export interface Env {
  DB: D1Database;
  AI: Ai;
  PDFS: R2Bucket;
  DEEPSEEK_API_KEY: string;
  INTERNAL_SECRET: string;
  // Renfort sur le compte Efficience Globale (voir remote.ts) — optionnels : sans eux, pas de repli.
  REMOTE_GATEWAY_URL?: string;
  REMOTE_GATEWAY_SECRET?: string;
  // Service binding vers le worker summarizer (conteneur Gemma, dernier recours) — optionnel.
  SUMMARIZER?: Fetcher;
  SUMMARIZER_ENABLED?: string; // "1" pour autoriser le conteneur Gemma (désactivé par défaut, voir summarizer-guard.ts)
  SUMMARIZER_SECRET?: string; // secret partagé avec le worker summarizer (posé sur les deux avec wrangler secret put)
}

// Forme commune renvoyée par chaque fournisseur (Workers AI ou DeepSeek officiel),
// pour que index.ts puisse traiter les deux de façon interchangeable.
export interface AiResult {
  text: string;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
}
