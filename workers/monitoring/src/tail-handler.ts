import type { Env } from "./types";

async function alertWebhook(env: Env, workerName: string, message: string): Promise<void> {
  if (!env.ADMIN_ALERT_WEBHOOK) return;
  try {
    await fetch(env.ADMIN_ALERT_WEBHOOK, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `🚨 [${workerName}] ${message}` }),
    });
  } catch {
    // Le webhook est un bonus best-effort — une panne du webhook ne doit pas faire
    // échouer la capture des événements elle-même.
  }
}

export async function handleTailEvents(events: TraceItem[], env: Env): Promise<void> {
  for (const event of events) {
    const workerName = event.scriptName ?? "inconnu";
    const hasException = event.exceptions.length > 0;

    if (!hasException && event.outcome === "ok") continue; // rien d'anormal, pas la peine de stocker

    const message = hasException
      ? event.exceptions.map((e) => `${e.name}: ${e.message}`).join("; ")
      : `outcome=${event.outcome}`;

    await env.DB.prepare(`INSERT INTO worker_events (id, worker_name, level, message, outcome) VALUES (?, ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), workerName, "error", message, event.outcome)
      .run();

    await alertWebhook(env, workerName, message);
  }
}
