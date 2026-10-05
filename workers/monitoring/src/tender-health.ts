import type { Env } from "./types";

// Rapport quotidien « AO sans date limite / sans résumé IA » (05/10/2026, demande de Kevin : surveiller
// toutes les AO et signaler celles qui n'ont pas de date limite ou de résumé). Lecture seule sur db-tenders
// (DB_TENDERS), aucune écriture là-bas — même principe que DB_AI pour l'alerte du conteneur de résumé.
// On ne compte que les AO actives (status='active' : les avis écartés — attributions, plans, rectificatifs —
// ne sont pas des opportunités et ne doivent pas apparaître ici).
const MARKER = "tender-health";

interface SourceRow {
  source: string | null;
  name: string | null;
  total: number;
  no_deadline: number;
  no_summary: number;
}

export async function checkTenderHealth(env: Env): Promise<void> {
  const { results } = await env.DB_TENDERS.prepare(
    `SELECT
       t.source AS source,
       s.name AS name,
       COUNT(*) AS total,
       SUM(CASE WHEN t.deadline_at IS NULL THEN 1 ELSE 0 END) AS no_deadline,
       SUM(CASE WHEN t.summary IS NULL OR t.summary = '' THEN 1 ELSE 0 END) AS no_summary
     FROM tenders t
     LEFT JOIN sources s ON s.id = t.source
     WHERE t.status = 'active'
     GROUP BY t.source
     ORDER BY no_deadline DESC`
  ).all<SourceRow>();

  const rows = results ?? [];
  const totalTenders = rows.reduce((sum, r) => sum + r.total, 0);
  const totalNoDeadline = rows.reduce((sum, r) => sum + r.no_deadline, 0);
  const totalNoSummary = rows.reduce((sum, r) => sum + r.no_summary, 0);

  const lines = rows
    .filter((r) => r.no_deadline > 0 || r.no_summary > 0)
    .map((r) => `- ${r.name ?? r.source ?? "source inconnue"} : ${r.no_deadline} sans date limite, ${r.no_summary} sans résumé (sur ${r.total} AO actifs)`);

  const message = `${totalNoDeadline} AO actifs sans date limite et ${totalNoSummary} sans résumé IA, sur ${totalTenders} AO actifs au total.`;

  await env.DB.prepare(`INSERT INTO worker_events (id, worker_name, level, message, outcome) VALUES (?, ?, 'log', ?, 'report')`)
    .bind(crypto.randomUUID(), MARKER, message)
    .run();

  if (!env.ADMIN_ALERT_SECRET) return;
  await env.NOTIFICATION.fetch("https://notification/send-admin-alert", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.ADMIN_ALERT_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      subject: "AOMakity : rapport quotidien des AO sans date limite / sans résumé",
      text:
        `${message}\n\n` +
        (lines.length > 0 ? `Détail par source (seules les sources concernées) :\n${lines.join("\n")}\n\n` : "Aucune source n'a d'AO concerné aujourd'hui.\n\n") +
        `Ce rapport ne modifie rien automatiquement : il sert à repérer les AO à rattraper à la main (messages deadlineOnly / detailsOnly sur enrichment-queue).`,
    }),
  });
}
