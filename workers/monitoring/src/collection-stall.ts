import type { Env } from "./types";

// Alerte « aucun nouvel AO depuis 48 h » (09/12/2026). Cas réel qui l'a motivée : R2 coupé sur le compte AOMakity
// (facture impayée) → plus aucun AO enregistré du 17/11 au 09/12/2026 sans que personne ne soit prévenu.
// Lecture seule sur db-tenders. On regarde le dernier AO ENREGISTRÉ (created_at), tous statuts confondus : une
// attribution ou un plan prouvent aussi que la collecte marche. Une alerte au plus toutes les 24 h, repérée par une
// ligne de worker_events (la supprimer pour réarmer tout de suite).
const MARKER = "collection-stall";
const STALL_HOURS = 48;
const REPEAT_HOURS = 24;

export async function checkCollectionStall(env: Env): Promise<void> {
  const latest = await env.DB_TENDERS.prepare(`SELECT MAX(created_at) AS last FROM tenders`).first<{ last: string | null }>();
  const last = latest?.last ? Date.parse(latest.last.replace(" ", "T") + (latest.last.includes("Z") ? "" : "Z")) : NaN;
  const hours = Number.isFinite(last) ? (Date.now() - last) / 3_600_000 : Infinity;
  if (hours < STALL_HOURS) return;

  const recent = await env.DB.prepare(
    `SELECT 1 FROM worker_events WHERE worker_name = ? AND created_at > datetime('now', ?) LIMIT 1`
  )
    .bind(MARKER, `-${REPEAT_HOURS} hours`)
    .first();
  if (recent) return;

  // Sources en échec récent : aide à trouver la cause (une erreur commune à toutes = panne d'un service partagé,
  // comme R2 ; une seule source = site modifié ou bloqué).
  const { results } = await env.DB_TENDERS.prepare(
    `SELECT name, last_success_at, last_error_at FROM sources
     WHERE active = 1 AND last_error_at IS NOT NULL AND (last_success_at IS NULL OR last_error_at > last_success_at)
     ORDER BY last_error_at DESC LIMIT 20`
  ).all<{ name: string; last_success_at: string | null; last_error_at: string }>();
  const failing = (results ?? []).map((s) => `- ${s.name} : dernière erreur ${s.last_error_at} UTC, dernier succès ${s.last_success_at ?? "jamais"}`);

  const since = Number.isFinite(hours) ? `depuis ${Math.floor(hours)} h (dernier enregistré le ${latest?.last} UTC)` : "(base vide)";
  const message = `Aucun nouvel appel d'offres enregistré ${since}.`;

  await env.DB.prepare(`INSERT INTO worker_events (id, worker_name, level, message, outcome) VALUES (?, ?, 'error', ?, 'alert')`)
    .bind(crypto.randomUUID(), MARKER, message)
    .run();

  if (!env.ADMIN_ALERT_SECRET) return;
  await env.NOTIFICATION.fetch("https://notification/send-admin-alert", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.ADMIN_ALERT_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      subject: "AOMakity : la collecte des appels d'offres semble arrêtée",
      text:
        `${message}\n\n` +
        (failing.length > 0
          ? `Sources actives en échec :\n${failing.join("\n")}\n\n`
          : "Aucune source n'est marquée en échec : vérifier le cron du collecteur et les files d'attente.\n\n") +
        "Pistes : facture Cloudflare impayée (R2 ou Workers coupés), file extractor bloquée, site source modifié. " +
        "Cette alerte se répète au plus une fois par 24 h tant que rien de nouveau n'arrive.",
    }),
  });
}
