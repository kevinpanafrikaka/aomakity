import type { AuthedUser, Env } from "./types";

// Offre de lancement (décisions de Kevin du 09/12 et du 23/12/2026) : un mois du forfait Entreprise offert, sans code,
// à toute organisation inscrite pendant la période de lancement (du 12/01/2027 au 07/02/2027, vars LAUNCH_TRIAL_*).
// Conditions, les mêmes que pour un abonnement Entreprise payé : email vérifié et profil Organisation complet (RCCM
// et NIF compris). Une seule fois par organisation : clés RCCM, NIF et company_id uniques dans launch_trials.
// À la fin des 30 jours, le cron d'expiration habituel (subscription.ts) remet le compte en Free.

export const TRIAL_DAYS = 30;
const DAY_MS = 86_400_000;

type TrialStatus =
  | "not_open" // la période n'a pas commencé
  | "closed" // la période est finie
  | "eligible" // tout est bon, l'essai peut être activé
  | "needs_email" // email non vérifié
  | "needs_organisation" // profil Organisation incomplet
  | "subscribed" // abonnement (payé ou offert) déjà en cours
  | "used" // cette organisation a déjà eu son essai (avec un autre compte)
  | "active" // l'essai de ce compte est en cours
  | "ended"; // l'essai de ce compte est terminé

interface Window {
  start: number; // premier instant de la période (UTC = heure de Conakry)
  end: number; // dernier instant de la période (inclus)
  startsOn: string;
  endsOn: string;
}

function windowOf(env: Env): Window | null {
  const startsOn = env.LAUNCH_TRIAL_START ?? "";
  const endsOn = env.LAUNCH_TRIAL_END ?? "";
  const start = Date.parse(`${startsOn}T00:00:00Z`);
  const end = Date.parse(`${endsOn}T23:59:59.999Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return { start, end, startsOn, endsOn };
}

interface OrgInfo {
  complete: boolean;
  companyId: string | null;
  rccmKey: string | null;
  nifKey: string | null;
  verified?: boolean;
  domainKey?: string | null;
}

async function internalGet<T>(env: Env, path: string): Promise<T> {
  const res = await env.USER.fetch(`https://internal${path}`, { headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` } });
  if (!res.ok) throw new Error(`user ${path} : HTTP ${res.status}`);
  return res.json<T>();
}

interface Evaluation {
  status: TrialStatus;
  trialEndsAt?: string;
  org?: OrgInfo;
}

// Calcule la situation du compte face à l'offre. Ne modifie rien.
async function evaluate(env: Env, auth: AuthedUser, now: number): Promise<Evaluation> {
  const mine = await env.DB.prepare(`SELECT ends_at FROM launch_trials WHERE user_id = ?`).bind(auth.userId).first<{ ends_at: string }>();
  if (mine) return { status: Date.parse(mine.ends_at) > now ? "active" : "ended", trialEndsAt: mine.ends_at };

  const window = windowOf(env);
  if (!window || now < window.start) return { status: "not_open" };
  if (now > window.end) return { status: "closed" };

  const current = await env.DB.prepare(`SELECT status, current_period_end FROM subscriptions WHERE user_id = ?`)
    .bind(auth.userId)
    .first<{ status: string; current_period_end: string }>();
  if (current && current.status !== "expired" && Date.parse(current.current_period_end) > now) return { status: "subscribed" };

  const { verified } = await internalGet<{ verified: boolean }>(env, `/internal/email-verified?userId=${encodeURIComponent(auth.userId)}`);
  if (!verified) return { status: "needs_email" };

  const org = await internalGet<OrgInfo>(env, `/internal/organisation-complete?userId=${encodeURIComponent(auth.userId)}`);
  // Décision de Kevin (27/12/2026) : même vérification que pour répondre aux AO (site + email du domaine), plus de
  // RCCM ni de NIF exigés. Une fois par organisation : company_id et domaine vérifié.
  if (!org.companyId || !org.verified || !org.domainKey) return { status: "needs_organisation" };

  const taken = await env.DB.prepare(`SELECT 1 FROM launch_trials WHERE company_id = ? OR domain_key = ?`)
    .bind(org.companyId, org.domainKey)
    .first();
  if (taken) return { status: "used", org };
  return { status: "eligible", org };
}

function view(env: Env, evaluation: Evaluation) {
  const window = windowOf(env);
  return {
    ok: true,
    status: evaluation.status,
    days: TRIAL_DAYS,
    startsOn: window?.startsOn ?? null,
    endsOn: window?.endsOn ?? null,
    trialEndsAt: evaluation.trialEndsAt ?? null,
  };
}

// GET /launch-trial : ce que l'écran doit afficher (bandeau, bouton).
export async function getLaunchTrial(env: Env, auth: AuthedUser): Promise<Response> {
  return Response.json(view(env, await evaluate(env, auth, Date.now())));
}

async function setPlan(env: Env, userId: string): Promise<void> {
  const res = await env.USER.fetch("https://internal/internal/set-plan", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ userId, plan: "entreprise" }),
  });
  if (!res.ok) throw new Error(`set-plan : HTTP ${res.status}`);
}

// POST /launch-trial/activate : accorde l'essai si le compte y a droit. Rejouable : un compte dont l'essai est déjà
// enregistré (par exemple après une panne du worker user) voit seulement son forfait reposé.
export async function activateLaunchTrial(env: Env, auth: AuthedUser): Promise<Response> {
  const now = Date.now();
  const evaluation = await evaluate(env, auth, now);

  if (evaluation.status === "active" && evaluation.trialEndsAt) {
    await setPlan(env, auth.userId);
    return Response.json(view(env, evaluation));
  }
  if (evaluation.status !== "eligible" || !evaluation.org) {
    return Response.json({ ...view(env, evaluation), ok: false, error: { code: evaluation.status, message: MESSAGES[evaluation.status] } }, { status: 409 });
  }

  const { companyId, rccmKey, nifKey, domainKey } = evaluation.org;
  const endsAt = new Date(now + TRIAL_DAYS * DAY_MS).toISOString();
  // L'index unique tranche entre deux demandes simultanées (deux onglets, deux comptes de la même organisation).
  const claimed = await env.DB.prepare(
    `INSERT OR IGNORE INTO launch_trials (user_id, company_id, domain_key, rccm_key, nif_key, ends_at) VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(auth.userId, companyId, domainKey, rccmKey, nifKey, endsAt)
    .run();
  if (!claimed.meta.changes) {
    const again = await evaluate(env, auth, now);
    if (again.status === "active") {
      await setPlan(env, auth.userId);
      return Response.json(view(env, again));
    }
    return Response.json({ ...view(env, again), ok: false, error: { code: "used", message: MESSAGES.used } }, { status: 409 });
  }

  await env.DB.prepare(
    `INSERT INTO subscriptions (id, user_id, plan, status, current_period_end) VALUES (?, ?, 'entreprise', 'active', ?)
     ON CONFLICT(user_id) DO UPDATE SET plan = 'entreprise', status = 'active', cancelled_at = NULL, current_period_end = excluded.current_period_end, updated_at = datetime('now')`
  )
    .bind(crypto.randomUUID(), auth.userId, endsAt)
    .run();
  await setPlan(env, auth.userId);
  console.log(JSON.stringify({ level: "info", worker: "payment", event: "launch_trial", userId: auth.userId, endsAt }));
  return Response.json(view(env, { status: "active", trialEndsAt: endsAt }));
}

const MESSAGES: Record<TrialStatus, string> = {
  not_open: "L'offre de lancement n'a pas encore commencé",
  closed: "L'offre de lancement est terminée",
  eligible: "",
  needs_email: "Vérifie ton email pour profiter du mois offert",
  needs_organisation: "Fais vérifier ton entreprise pour profiter du mois offert",
  subscribed: "Tu as déjà un abonnement en cours",
  used: "Ton organisation a déjà profité du mois offert",
  active: "",
  ended: "Tu as déjà profité du mois offert",
};

// Rappels avant la fin de l'essai (J-7, J-3, J-1), une fois par jour. Chaque rappel n'est envoyé qu'une fois
// (last_reminder) ; un rappel manqué (panne) n'est pas rattrapé si un plus proche est déjà dû : on envoie le plus proche.
const REMINDERS = [1, 3, 7];

export async function sendTrialReminders(env: Env, now = Date.now()): Promise<number> {
  const { results } = await env.DB.prepare(
    `SELECT user_id, ends_at, last_reminder FROM launch_trials WHERE ends_at > ? AND ends_at <= ? LIMIT 500`
  )
    .bind(new Date(now).toISOString(), new Date(now + 7 * DAY_MS + DAY_MS / 2).toISOString())
    .all<{ user_id: string; ends_at: string; last_reminder: number | null }>();

  let sent = 0;
  for (const trial of results) {
    const daysLeft = Math.max(1, Math.round((Date.parse(trial.ends_at) - now) / DAY_MS));
    const due = REMINDERS.find((d) => daysLeft <= d);
    if (!due || (trial.last_reminder !== null && trial.last_reminder <= due)) continue;

    // L'abonné a déjà payé pendant l'essai : pas de rappel.
    // Un paiement pendant l'essai rallonge la période au-delà de sa fin (activate.ts) : c'est ce qu'on regarde.
    const sub = await env.DB.prepare(`SELECT status, current_period_end FROM subscriptions WHERE user_id = ?`)
      .bind(trial.user_id)
      .first<{ status: string; current_period_end: string }>();
    const paid = !!sub && sub.status === "active" && Date.parse(sub.current_period_end) > Date.parse(trial.ends_at) + DAY_MS;
    const claimed = await env.DB.prepare(`UPDATE launch_trials SET last_reminder = ? WHERE user_id = ? AND (last_reminder IS NULL OR last_reminder > ?)`)
      .bind(due, trial.user_id, due)
      .run();
    if (!claimed.meta.changes || paid) continue;

    const endDate = new Date(trial.ends_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
    const title = due === 1 ? "Ton mois Entreprise offert se termine demain" : `Ton mois Entreprise offert se termine dans ${due} jours`;
    const body =
      `Il prend fin le ${endDate}. Ensuite, ton compte repasse au forfait Gratuit : plus d'alertes instantanées ni de rapport quotidien. ` +
      `Pour les garder, choisis un forfait dans Mon abonnement.`;
    try {
      const res = await env.NOTIFICATION.fetch("https://notification/notify-user", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
        body: JSON.stringify({ userId: trial.user_id, title, body, url: "/abonnement", email: true }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      sent++;
    } catch (err) {
      // Rappel perdu plutôt qu'envoyé deux fois : on ne remet pas last_reminder en arrière.
      console.log(JSON.stringify({ level: "warn", worker: "payment", userId: trial.user_id, message: `rappel d'essai : ${String(err)}` }));
    }
  }
  return sent;
}
