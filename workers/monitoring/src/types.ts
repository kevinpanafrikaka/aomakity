export interface Env {
  DB: D1Database;
  ADMIN_ALERT_WEBHOOK?: string;
  DB_AI: D1Database;
  NOTIFICATION: Fetcher;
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
