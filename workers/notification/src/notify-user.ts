import type { Env, UserNotice } from "./types";
import { pushToUser } from "./push";
import { teamNoticeEmailMessage } from "./templates";
import { sendEmail } from "./channels/email";

// Message à une personne : cloche + appareil, et email si demandé. Appelé par la route /notify-user (workers user et
// payment) et par la file notification-queue (worker issuer, 30/12/2026).
// `notificationId` stable = rejouable : un second passage ne refait ni la cloche ni l'appareil, seulement l'email raté.
export async function notifyUser(env: Env, notice: UserNotice, notificationId: string): Promise<"sent" | "invalid" | "unknown_user"> {
  const { userId, title, body, email } = notice;
  if (!userId || !title || !body) return "invalid";
  const path = notice.url && notice.url.startsWith("/") && !notice.url.startsWith("//") ? notice.url : "/app/equipe";
  const user = await env.DB_USERS.prepare(`SELECT email FROM users WHERE id = ?`).bind(userId).first<{ email: string }>();
  if (!user) return "unknown_user";

  const inserted = await env.DB_USERS.prepare(`INSERT OR IGNORE INTO notifications (id, user_id, kind, title, body, data) VALUES (?, ?, 'team', ?, ?, ?)`)
    .bind(notificationId, userId, title.slice(0, 200), body.slice(0, 500), JSON.stringify({ link: path }))
    .run();
  if (inserted.meta.changes > 0) {
    await pushToUser(env, userId, { title: title.slice(0, 200), body: body.slice(0, 500), url: path, tag: `team-${notificationId}` });
  }
  if (email) {
    const message = teamNoticeEmailMessage(title.slice(0, 200), body.slice(0, 500), `${env.FRONTEND_URL ?? "https://app.aomakity.com"}${path}`);
    await sendEmail(env, user.email, message.subject, message.emailBody);
  }
  return "sent";
}
