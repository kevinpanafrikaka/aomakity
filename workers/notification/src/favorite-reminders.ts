import type { Env } from "./types";
import { pushToUser } from "./push";

// Rappel d'échéance des favoris, dans la cloche (30/09/2026, Pro et Entreprise). Tourne chaque matin (cron 07:00 UTC = 07:00 en
// Guinée) : pour chaque favori encore ouvert dont la date limite tombe aujourd'hui ou dans les 3 jours, une notification, une seule
// par utilisateur et par AO (index unique). Un AO enregistré tard (à 1 jour de la clôture) est donc rappelé dès le matin suivant.
const REMINDER_DAYS = 3;
const MAX_PER_USER = 10;

interface FavoriteRow {
  user_id: string;
  id: string;
  title: string;
  deadline_at: string;
}

function whenLabel(days: number): string {
  if (days <= 0) return "se termine aujourd'hui";
  if (days === 1) return "se termine demain";
  return `se termine dans ${days} jours`;
}

function frDate(deadline: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(deadline);
  if (!m) return "";
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export async function runFavoriteReminders(env: Env): Promise<{ users: number; created: number }> {
  const { results: favorites } = await env.DB_TENDERS.prepare(
    `SELECT f.user_id, t.id, COALESCE(t.display_title, t.title) AS title, t.deadline_at
     FROM favorites f JOIN tenders t ON t.id = f.tender_id
     WHERE t.status = 'active' AND t.deadline_at IS NOT NULL
       AND date(t.deadline_at) BETWEEN date('now') AND date('now', '+${REMINDER_DAYS} days')
     ORDER BY t.deadline_at ASC`
  ).all<FavoriteRow>();
  if (favorites.length === 0) return { users: 0, created: 0 };

  // Utilisateurs éligibles : Pro et Entreprise avec l'interrupteur activé (par lots, limite de paramètres d'une requête D1).
  const ids = [...new Set(favorites.map((f) => f.user_id))];
  const eligible = new Set<string>();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const { results } = await env.DB_USERS.prepare(
      `SELECT id FROM users WHERE id IN (${chunk.map(() => "?").join(",")}) AND plan IN ('pro', 'entreprise') AND notif_reminders_enabled = 1`
    )
      .bind(...chunk)
      .all<{ id: string }>();
    results.forEach((r) => eligible.add(r.id));
  }

  const today = Date.now();
  const perUser = new Map<string, number>();
  const statements: D1PreparedStatement[] = [];
  const pushes: Array<{ userId: string; title: string; body: string; tag: string; notificationId: string }> = [];
  for (const fav of favorites) {
    if (!eligible.has(fav.user_id)) continue;
    const count = perUser.get(fav.user_id) ?? 0;
    if (count >= MAX_PER_USER) continue;
    perUser.set(fav.user_id, count + 1);
    const days = Math.round((Date.parse(fav.deadline_at.slice(0, 10)) - Date.parse(new Date(today).toISOString().slice(0, 10))) / 86_400_000);
    const title = `Rappel : un de tes favoris ${whenLabel(days)}`;
    const notificationId = crypto.randomUUID();
    pushes.push({ userId: fav.user_id, title, body: `${fav.title} · date limite : ${frDate(fav.deadline_at)}`, tag: `reminder-${fav.id}`, notificationId });
    statements.push(
      env.DB_USERS.prepare(
        `INSERT OR IGNORE INTO notifications (id, user_id, kind, title, body, data, tender_id) VALUES (?, ?, 'fav_reminder', ?, ?, ?, ?)`
      ).bind(
        notificationId,
        fav.user_id,
        title,
        `${fav.title} · date limite : ${frDate(fav.deadline_at)}`,
        JSON.stringify({ tenderIds: [fav.id], deadline: fav.deadline_at.slice(0, 10) }),
        fav.id
      )
    );
  }
  // Seuls les rappels réellement créés (pas les doublons ignorés par l'index unique) sont envoyés sur les appareils.
  let created = 0;
  for (let i = 0; i < statements.length; i += 50) {
    const results = await env.DB_USERS.batch(statements.slice(i, i + 50));
    for (let j = 0; j < results.length; j++) {
      if ((results[j]?.meta.changes ?? 0) === 0) continue;
      created++;
      const push = pushes[i + j];
      if (push) await pushToUser(env, push.userId, { title: push.title, body: push.body, url: `/app?notif=${push.notificationId}`, tag: push.tag });
    }
  }
  return { users: perUser.size, created };
}
