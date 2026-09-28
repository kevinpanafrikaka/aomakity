import type { Env } from "./types";

// Workers purement queue (extractor, ocr) n'ont pas de handler fetch — pas de sens à les
// ping ici, leur santé n'est visible que via les erreurs captées par le Tail Worker.
const HTTP_WORKERS = ["collector", "ai-gateway", "notification", "auth", "user", "tenders", "api-gateway", "payment"];

export async function runHealthChecks(env: Env): Promise<void> {
  await Promise.all([
    ...HTTP_WORKERS.map(async (workerName) => {
      const startedAt = Date.now();
      try {
        await fetch(`https://${workerName}.makony.workers.dev/`, { method: "GET" });
        const latencyMs = Date.now() - startedAt;
        await upsertHealth(env, workerName, "up", latencyMs);
      } catch {
        await upsertHealth(env, workerName, "down", null);
      }
    }),
    checkEvolutionWhatsapp(env),
  ]);
}

// Surveille la connexion WhatsApp d'Evolution API (hébergé sur Northflank, hors Cloudflare
// — voir NORTHFLANK_CONTEXT.md §8.4). "open" = session WhatsApp active, tout le reste
// (close, connecting, ou une erreur réseau/HTTP) est traité comme "down" : dans tous ces
// cas, le worker notification ne peut pas envoyer de WhatsApp tant que ce n'est pas résolu
// (reconnexion manuelle via QR code, ou instance/service à relancer côté Northflank).
async function checkEvolutionWhatsapp(env: Env): Promise<void> {
  const startedAt = Date.now();
  try {
    const response = await fetch(`${env.EVOLUTION_API_URL}/instance/connectionState/${env.EVOLUTION_INSTANCE}`, {
      headers: { apikey: env.EVOLUTION_API_KEY },
    });
    if (!response.ok) {
      await upsertHealth(env, "evolution-whatsapp", "down", null);
      return;
    }
    const data = (await response.json()) as { instance?: { state?: string } };
    const latencyMs = Date.now() - startedAt;
    await upsertHealth(env, "evolution-whatsapp", data.instance?.state === "open" ? "up" : "down", latencyMs);
  } catch {
    await upsertHealth(env, "evolution-whatsapp", "down", null);
  }
}

async function upsertHealth(env: Env, workerName: string, status: "up" | "down", latencyMs: number | null): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO worker_health (worker_name, status, latency_ms, checked_at) VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(worker_name) DO UPDATE SET status = excluded.status, latency_ms = excluded.latency_ms, checked_at = excluded.checked_at`
  )
    .bind(workerName, status, latencyMs)
    .run();
}
