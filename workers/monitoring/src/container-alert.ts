import type { Env } from "./types";

// Alerte « le conteneur de résumé (Gemma, workers/summarizer) se réveille trop souvent » (01/10/2026).
// Le conteneur est le DERNIER recours d'ai-gateway : s'il est sollicité, c'est que Workers AI, le renfort Efficience Globale et DeepSeek ont
// tous échoué. ai-gateway écrit une ligne `summarizer@attempt` dans ai_usage à chaque tentative (réussie ou non). Chaque réveil réserve 12 Gio
// de mémoire (facturés tant qu'il est éveillé), d'où une alerte dès que ça se répète.
const PER_HOUR_LIMIT = 3; // 3 tentatives ou plus en 1 heure
const PER_DAY_LIMIT = 10; // 10 tentatives ou plus en 24 heures
const COOLDOWN_HOURS = 6; // pas plus d'un email toutes les 6 heures
const MARKER = "container-wakeups";

export async function checkContainerWakeups(env: Env): Promise<void> {
  const counts = await env.DB_AI.prepare(
    `SELECT
       SUM(CASE WHEN created_at >= datetime('now', '-1 hour') THEN 1 ELSE 0 END) AS hour,
       COUNT(*) AS day,
       MAX(created_at) AS last
     FROM ai_usage WHERE model = 'summarizer@attempt' AND created_at >= datetime('now', '-24 hours')`
  ).first<{ hour: number | null; day: number; last: string | null }>();
  const hour = counts?.hour ?? 0;
  const day = counts?.day ?? 0;
  if (hour < PER_HOUR_LIMIT && day < PER_DAY_LIMIT) return;

  const recent = await env.DB.prepare(`SELECT 1 AS found FROM worker_events WHERE worker_name = ? AND created_at >= datetime('now', ?) LIMIT 1`)
    .bind(MARKER, `-${COOLDOWN_HOURS} hours`)
    .first();
  if (recent) return;

  const message = `Le conteneur de résumé IA a été sollicité ${hour} fois dans la dernière heure et ${day} fois en 24 h (dernière tentative : ${counts?.last ?? "?"} UTC).`;
  await env.DB.prepare(`INSERT INTO worker_events (id, worker_name, level, message, outcome) VALUES (?, ?, 'error', ?, 'alert')`)
    .bind(crypto.randomUUID(), MARKER, message)
    .run();

  if (env.ADMIN_ALERT_WEBHOOK) {
    await fetch(env.ADMIN_ALERT_WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: `🚨 [${MARKER}] ${message}` }) }).catch(() => undefined);
  }
  if (!env.ADMIN_ALERT_SECRET) return;
  await env.NOTIFICATION.fetch("https://notification/send-admin-alert", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.ADMIN_ALERT_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      subject: "AOMakity : le conteneur de résumé IA se réveille souvent",
      text:
        `${message}\n\n` +
        `Ce conteneur (Gemma, 12 Gio de mémoire) n'est appelé qu'en dernier recours : Workers AI, le renfort Efficience Globale et DeepSeek ont donc échoué ces dernières heures.\n\n` +
        `À vérifier :\n- le quota Workers AI (10 000 neurones par jour) et le solde DeepSeek ;\n- le tableau de bord Cloudflare, Containers puis summarizer-summarycontainer, onglet Metrics ;\n` +
        `- la table ai_usage de db-ai (lignes summarizer@attempt).\n\nCette alerte ne se répète pas avant ${COOLDOWN_HOURS} h.`,
    }),
  });
}
