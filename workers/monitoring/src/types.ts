export interface Env {
  DB: D1Database;
  ADMIN_ALERT_WEBHOOK?: string;
  DB_AI: D1Database;
  DB_TENDERS: D1Database; // lecture seule (05/10/2026) : rapport quotidien des AO sans date limite / sans résumé
  NOTIFICATION: Fetcher;
  // Liaisons internes pour les contrôles de santé (25/12/2026).
  COLLECTOR: Fetcher;
  AI_GATEWAY: Fetcher;
  AUTH: Fetcher;
  USER: Fetcher;
  TENDERS: Fetcher;
  API_GATEWAY: Fetcher;
  PAYMENT: Fetcher;
  ADMIN_ALERT_SECRET?: string; // secret partagé avec le worker notification
  EVOLUTION_API_URL: string;
  EVOLUTION_API_KEY: string;
  EVOLUTION_INSTANCE: string;
}

export interface WorkerEventRow {
  id: string;
  worker_name: string;
  level: "log" | "error";
  message: string;
  outcome: string | null;
  created_at: string;
}

export interface WorkerHealthRow {
  worker_name: string;
  status: "up" | "down";
  latency_ms: number | null;
  checked_at: string;
}
