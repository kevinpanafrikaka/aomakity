import { setPlan } from "./activate";
import { balanceOf, fail, formatAom, GNF_PER_UNIT, log, move, notEnough } from "./aom";
import { PLAN_PRICES, periodDays, planName } from "./plans";
import type { AuthedUser, Env, Period, Plan } from "./types";

// Payer un forfait avec le solde, puis le renouveler automatiquement (décisions de Kevin du 27/12/2026) :
//   - activé par défaut à l'achat, l'utilisateur peut le couper à tout moment ;
//   - prévenu 3 jours avant ;
//   - solde insuffisant à la date : rien n'est retiré, le forfait s'arrête à sa date.

const DAY_MS = 86_400_000;
const NOTICE_DAYS = 3;

// Prix en dixièmes d'AOM, déduit du prix en GNF (une seule source : plans.ts).
export function planUnits(plan: Plan, period: Period): number {
  return PLAN_PRICES[plan][period] / GNF_PER_UNIT;
}

async function userGet<T>(env: Env, path: string): Promise<T> {
  const res = await env.USER.fetch(`https://internal${path}`, { headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` } });
  if (!res.ok) throw new Error(`user ${path.split("?")[0]} : HTTP ${res.status}`);
  return res.json<T>();
}

function label(plan: Plan, period: Period): string {
  const duration = period === "monthly" ? "1 mois" : plan === "entreprise" ? "6 mois" : "12 mois";
  return `${planName(plan)}, ${duration}`;
}

// POST /aom/subscribe {plan, period, autoRenew, requestId}. requestId est créé par la page : un double clic ou une réponse
// perdue puis renvoyée ne débite qu'une fois.
export async function subscribeWithAom(
  env: Env,
  auth: AuthedUser,
  body: { plan?: unknown; period?: unknown; autoRenew?: unknown; requestId?: unknown }
): Promise<Response> {
  const plan = body.plan as Plan;
  const period = (body.period ?? "monthly") as Period;
  if (plan !== "pro" && plan !== "entreprise") return fail(400, "bad_request", "Forfait inconnu.");
  if (period !== "monthly" && period !== "annual") return fail(400, "bad_request", "Durée inconnue.");
  if (typeof body.requestId !== "string" || !/^[0-9a-f-]{36}$/.test(body.requestId)) return fail(400, "bad_request", "requestId requis.");

  const userId = encodeURIComponent(auth.userId);
  const { verified } = await userGet<{ verified: boolean }>(env, `/internal/email-verified?userId=${userId}`);
  if (!verified) return fail(403, "email_not_verified", "Vérifie ton email avant de prendre un forfait.");
  // Nimba : profil d'entreprise complet, OU entreprise vérifiée par son domaine (même condition que les AOM offerts).
  if (plan === "entreprise") {
    const [org, company] = await Promise.all([
      userGet<{ complete: boolean }>(env, `/internal/organisation-complete?userId=${userId}`),
      userGet<{ verified: boolean }>(env, `/internal/company-status?userId=${userId}`),
    ]);
    if (!org.complete && !company.verified) return fail(403, "organisation_incomplete", "Vérifie ton entreprise avant de prendre le forfait Nimba.");
  }

  const current = await env.DB.prepare(`SELECT plan, status, current_period_end FROM subscriptions WHERE user_id = ?`)
    .bind(auth.userId)
    .first<{ plan: Plan; status: string; current_period_end: string }>();
  const running = !!current && current.status !== "expired" && Date.parse(current.current_period_end) > Date.now();
  // Passer de Nimba à Nakry en cours de période ferait perdre les jours Nimba déjà payés : on attend la fin.
  if (running && current.plan === "entreprise" && plan === "pro") {
    return fail(409, "downgrade_running", "Ton forfait Nimba est encore en cours. Tu pourras prendre Nakry à la fin de sa période.");
  }

  const units = planUnits(plan, period);
  const ref = `${auth.userId}:${body.requestId}`;
  // Le débit et la nouvelle période s'écrivent dans la même transaction : jamais d'AOM retirés sans forfait, ni l'inverse.
  // Même forfait encore en cours : la période s'ajoute à la fin de l'ancienne (calcul fait par SQL, donc juste même si deux
  // demandes arrivent en même temps). Sinon elle part de maintenant.
  const outcome = await move(env, { userId: auth.userId, delta: -units, reason: "subscription", ref, label: label(plan, period) }, [
    env.DB.prepare(
      `INSERT INTO subscriptions (id, user_id, plan, status, current_period_end, last_transaction_id, auto_renew, period)
       VALUES (?1, ?2, ?3, 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?4), ?5, ?6, ?7)
       ON CONFLICT(user_id) DO UPDATE SET
         current_period_end = strftime('%Y-%m-%dT%H:%M:%fZ',
           CASE WHEN status IN ('active', 'cancelled') AND plan = excluded.plan AND current_period_end > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                THEN current_period_end ELSE 'now' END, ?4),
         plan = excluded.plan, status = 'active', cancelled_at = NULL, last_transaction_id = excluded.last_transaction_id,
         auto_renew = excluded.auto_renew, period = excluded.period, updated_at = datetime('now')`
    ).bind(crypto.randomUUID(), auth.userId, plan, `+${periodDays(plan, period)} days`, ref, body.autoRenew !== false ? 1 : 0, period),
  ]);
  if (outcome === "insufficient") return notEnough(units, await balanceOf(env, auth.userId));
  if (outcome === "stale") return fail(409, "retry", "Ton forfait vient de changer. Recharge la page et réessaie.");

  // « already » : même requestId renvoyé (double clic, réponse perdue). Rien n'est débité, on remet seulement le compte en accord.
  const sub = await env.DB.prepare(`SELECT plan, period, status, current_period_end, auto_renew FROM subscriptions WHERE user_id = ?`)
    .bind(auth.userId)
    .first<{ plan: Plan; period: Period; status: string; current_period_end: string; auto_renew: number }>();
  if (!sub || sub.status === "expired") return fail(409, "retry", "Cette demande a déjà été traitée. Recharge la page.");
  try {
    await setPlan(env, { user_id: auth.userId, plan: sub.plan });
  } catch (err) {
    log("error", "Forfait payé en AOM mais compte non mis à jour (repris par le cron de 15 min)", { userId: auth.userId, ref, message: String(err) });
    return fail(503, "activation_pending", "Ton forfait est payé et sera actif dans quelques minutes.");
  }
  return Response.json({
    ok: true,
    plan: sub.plan,
    period: sub.period,
    periodEnd: sub.current_period_end,
    autoRenew: sub.auto_renew === 1,
    balance: await balanceOf(env, auth.userId),
  });
}

// Cron de 15 min : repose le forfait des comptes ayant payé en AOM dans la dernière heure (sans effet s'il est déjà posé).
// Rattrape une panne du worker user au moment de l'achat.
export async function syncRecentPlans(env: Env): Promise<void> {
  const { results } = await env.DB.prepare(
    `SELECT s.user_id, s.plan FROM subscriptions s WHERE s.status = 'active' AND s.current_period_end > ?
       AND EXISTS (SELECT 1 FROM aom_ledger l WHERE l.user_id = s.user_id AND l.reason IN ('subscription', 'renewal') AND l.created_at > datetime('now', '-1 hour'))
     LIMIT 200`
  )
    .bind(new Date().toISOString())
    .all<{ user_id: string; plan: Plan }>();
  for (const sub of results) {
    try {
      await setPlan(env, sub);
    } catch (err) {
      log("error", "Forfait non reposé", { userId: sub.user_id, message: String(err) });
    }
  }
}

// POST /aom/auto-renew {enabled}. Réactiver annule aussi une ancienne résiliation.
export async function setAutoRenew(env: Env, auth: AuthedUser, body: { enabled?: unknown }): Promise<Response> {
  if (typeof body.enabled !== "boolean") return fail(400, "bad_request", "enabled doit être vrai ou faux.");
  const result = await env.DB.prepare(
    `UPDATE subscriptions SET auto_renew = ?1, status = CASE WHEN ?1 = 1 THEN 'active' ELSE status END,
            cancelled_at = CASE WHEN ?1 = 1 THEN NULL ELSE cancelled_at END, updated_at = datetime('now')
     WHERE user_id = ?2 AND status IN ('active', 'cancelled') AND current_period_end > ?3`
  )
    .bind(body.enabled ? 1 : 0, auth.userId, new Date().toISOString())
    .run();
  if (!result.meta.changes) return fail(404, "no_active_subscription", "Aucun forfait en cours.");
  return Response.json({ ok: true, autoRenew: body.enabled });
}

interface RenewRow {
  id: string;
  user_id: string;
  plan: Plan;
  period: Period;
  current_period_end: string;
}

async function notify(env: Env, userId: string, title: string, body: string): Promise<void> {
  const res = await env.NOTIFICATION.fetch("https://internal/notify-user", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ userId, title, body, url: "/app/solde", email: true }),
  });
  if (!res.ok) throw new Error(`notify-user : HTTP ${res.status}`);
}

function frDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
}

// Cron de 3 h, AVANT l'expiration des forfaits : renouvelle ceux dont la période est finie. La référence contient la fin de
// période : un même mois ne peut être débité qu'une fois, même si le cron repasse après une panne.
export async function renewSubscriptions(env: Env, now = Date.now()): Promise<{ renewed: number; short: number }> {
  const { results } = await env.DB.prepare(
    `SELECT id, user_id, plan, period, current_period_end FROM subscriptions WHERE status = 'active' AND auto_renew = 1 AND current_period_end < ? LIMIT 500`
  )
    .bind(new Date(now).toISOString())
    .all<RenewRow>();
  let renewed = 0;
  let short = 0;
  for (const sub of results) {
    const ref = `${sub.user_id}:${sub.current_period_end}`;
    try {
      const units = planUnits(sub.plan, sub.period);
      // Repart de la fin de l'ancienne période (le cron passe quelques heures après), ou de maintenant après une longue panne.
      const from = Math.max(Date.parse(sub.current_period_end), now - NOTICE_DAYS * DAY_MS);
      const end = new Date(from + periodDays(sub.plan, sub.period) * DAY_MS).toISOString();
      // Si l'utilisateur vient de couper le réabonnement ou de changer de forfait, plan devient NULL : la contrainte NOT NULL
      // annule toute la transaction, débit compris (« stale »).
      const outcome = await move(env, { userId: sub.user_id, delta: -units, reason: "renewal", ref, label: label(sub.plan, sub.period) }, [
        env.DB.prepare(
          `UPDATE subscriptions SET plan = CASE WHEN auto_renew = 1 AND status = 'active' AND plan = ?1 AND current_period_end = ?2 THEN plan ELSE NULL END,
                  current_period_end = ?3, last_transaction_id = ?4, updated_at = datetime('now') WHERE user_id = ?5`
        ).bind(sub.plan, sub.current_period_end, end, `renewal:${ref}`, sub.user_id),
      ]);
      if (outcome === "stale" || outcome === "already") continue;
      if (outcome === "insufficient") {
        short++;
        await notify(
          env,
          sub.user_id,
          `Ton forfait ${planName(sub.plan)} s'est arrêté`,
          `Il fallait ${formatAom(units)} AOM pour le renouveler et ton solde était insuffisant. Rien n'a été retiré. Recharge ton solde pour le reprendre.`
        );
        continue; // expireSubscriptions remet ensuite le compte en Gratuit
      }
      renewed++;
      await notify(
        env,
        sub.user_id,
        `Forfait ${planName(sub.plan)} renouvelé`,
        `${formatAom(units)} AOM ont été retirés de ton solde. Ton forfait est actif jusqu'au ${frDate(end)}.`
      );
    } catch (err) {
      log("error", "Renouvellement ou message incomplet", { userId: sub.user_id, ref, message: String(err) });
    }
  }
  return { renewed, short };
}

// Cron de 8 h : rappel 3 jours avant le renouvellement, une seule fois par période.
export async function sendRenewalNotices(env: Env, now = Date.now()): Promise<number> {
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.user_id, s.plan, s.period, s.current_period_end FROM subscriptions s
     WHERE s.status = 'active' AND s.auto_renew = 1 AND s.current_period_end > ? AND s.current_period_end <= ?
       AND (s.renew_notice IS NULL OR s.renew_notice <> s.current_period_end) LIMIT 500`
  )
    .bind(new Date(now).toISOString(), new Date(now + NOTICE_DAYS * DAY_MS).toISOString())
    .all<RenewRow>();
  let sent = 0;
  for (const sub of results) {
    const claimed = await env.DB.prepare(`UPDATE subscriptions SET renew_notice = current_period_end WHERE id = ? AND (renew_notice IS NULL OR renew_notice <> current_period_end)`)
      .bind(sub.id)
      .run();
    if (!claimed.meta.changes) continue;
    const units = planUnits(sub.plan, sub.period);
    const balance = await balanceOf(env, sub.user_id);
    const date = frDate(sub.current_period_end);
    try {
      if (balance >= units) {
        await notify(
          env,
          sub.user_id,
          `Ton forfait ${planName(sub.plan)} se renouvelle le ${date}`,
          `${formatAom(units)} AOM seront retirés de ton solde (${formatAom(balance)} AOM). Tu peux couper le réabonnement automatique dans Mon solde.`
        );
      } else {
        await notify(
          env,
          sub.user_id,
          `Il te manque ${formatAom(units - balance)} AOM pour garder ${planName(sub.plan)}`,
          `Ton forfait se termine le ${date}. Recharge ton solde avant cette date pour qu'il continue. Sinon il s'arrête, et rien n'est retiré.`
        );
      }
      sent++;
    } catch (err) {
      log("warn", "Rappel de renouvellement non envoyé", { userId: sub.user_id, message: String(err) });
    }
  }
  return sent;
}
