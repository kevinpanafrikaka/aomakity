import type { AuthedUser, Env, UpdateAlertsRequest } from "./types";

// Limites distinctes par dimension pour Pro (décision du 27/09/2026) — auparavant une seule
// valeur partagée entre secteurs et régions.
const PRO_MAX_SECTORS = 3;
const PRO_MAX_REGIONS = 2;

export async function getAlerts(env: Env, auth: AuthedUser): Promise<Response> {
  const [sectors, regions, user] = await Promise.all([
    env.DB.prepare(`SELECT sector FROM alert_sectors WHERE user_id = ?`).bind(auth.userId).all<{ sector: string }>(),
    env.DB.prepare(`SELECT region FROM alert_regions WHERE user_id = ?`).bind(auth.userId).all<{ region: string }>(),
    env.DB.prepare(`SELECT digest_hour, digest_enabled, instant_enabled, notif_report_enabled, notif_follows_enabled, notif_reminders_enabled, notif_messages_enabled, example_sent_at FROM users WHERE id = ?`)
      .bind(auth.userId)
      .first<{ digest_hour: number; digest_enabled: number; instant_enabled: number; notif_report_enabled: number; notif_follows_enabled: number; notif_reminders_enabled: number; notif_messages_enabled: number; example_sent_at: string | null }>(),
  ]);

  return Response.json({
    ok: true,
    alerts: {
      sectors: sectors.results.map((r) => r.sector),
      regions: regions.results.map((r) => r.region),
      digestHour: user?.digest_hour ?? 8,
      // Interrupteurs par canal (30/09/2026) : email et cloche se règlent séparément.
      digestEmail: (user?.digest_enabled ?? 1) === 1,
      instantEmail: (user?.instant_enabled ?? 1) === 1,
      reportInApp: (user?.notif_report_enabled ?? 1) === 1,
      followsInApp: (user?.notif_follows_enabled ?? 1) === 1,
      remindersInApp: (user?.notif_reminders_enabled ?? 1) === 1,
      messagesPush: (user?.notif_messages_enabled ?? 1) === 1, // notifications de l'appareil pour les messages d'équipe (tous forfaits)
      // « Envoyer un exemple » n'est utilisable qu'une fois par compte (migration 035).
      exampleSent: user?.example_sent_at != null,
    },
  });
}

// Depuis le 26/09/2026, Free peut aussi enregistrer ses préférences (utilisé dès le
// formulaire d'onboarding après inscription) — mais ne reçoit jamais d'alerte réelle,
// filtré par plan à l'envoi dans notification/match.ts. Enregistrer la préférence n'est
// donc plus le même geste que l'activer : c'est juste une donnée de profil/upsell.
//
// digestHour (27/09/2026) : heure UTC du rapport quotidien groupé — Pro ET Entreprise
// (Entreprise cumule le rapport quotidien ET les alertes instantanées existantes, voir
// notification/handle-new-tender.ts). Free n'a de toute façon aucun envoi réel. Colonne
// ignorée pour Free.
export async function updateAlerts(env: Env, auth: AuthedUser, body: UpdateAlertsRequest): Promise<Response> {
  if (auth.plan === "pro" && (body.sectors.length > PRO_MAX_SECTORS || body.regions.length > PRO_MAX_REGIONS)) {
    return Response.json(
      {
        ok: false,
        error: {
          code: "plan_limit",
          message: `Le plan Pro autorise au maximum ${PRO_MAX_SECTORS} secteurs et ${PRO_MAX_REGIONS} régions`,
        },
      },
      { status: 403 }
    );
  }

  if (body.digestHour !== undefined && (!Number.isInteger(body.digestHour) || body.digestHour < 0 || body.digestHour > 23)) {
    return Response.json(
      { ok: false, error: { code: "invalid_request", message: "digestHour doit être un entier entre 0 et 23" } },
      { status: 400 }
    );
  }

  const uniqueSectors = [...new Set(body.sectors)];
  const uniqueRegions = [...new Set(body.regions)];

  const statements = [
    env.DB.prepare(`DELETE FROM alert_sectors WHERE user_id = ?`).bind(auth.userId),
    env.DB.prepare(`DELETE FROM alert_regions WHERE user_id = ?`).bind(auth.userId),
    ...uniqueSectors.map((sector) =>
      env.DB.prepare(`INSERT INTO alert_sectors (user_id, sector) VALUES (?, ?)`).bind(auth.userId, sector)
    ),
    ...uniqueRegions.map((region) =>
      env.DB.prepare(`INSERT INTO alert_regions (user_id, region) VALUES (?, ?)`).bind(auth.userId, region)
    ),
  ];

  if ((auth.plan === "pro" || auth.plan === "entreprise") && body.digestHour !== undefined) {
    statements.push(
      env.DB.prepare(`UPDATE users SET digest_hour = ? WHERE id = ?`).bind(body.digestHour, auth.userId)
    );
  }

  // Interrupteurs : seulement pour Pro et Entreprise ; l'alerte instantanée par email est propre à Entreprise.
  if (auth.plan === "pro" || auth.plan === "entreprise") {
    const flag = (value: boolean | undefined) => (value === undefined ? null : value ? 1 : 0);
    statements.push(
      env.DB.prepare(
        `UPDATE users SET digest_enabled = COALESCE(?, digest_enabled), notif_report_enabled = COALESCE(?, notif_report_enabled),
           notif_follows_enabled = COALESCE(?, notif_follows_enabled), instant_enabled = COALESCE(?, instant_enabled),
           notif_reminders_enabled = COALESCE(?, notif_reminders_enabled) WHERE id = ?`
      ).bind(flag(body.digestEmail), flag(body.reportInApp), flag(body.followsInApp), auth.plan === "entreprise" ? flag(body.instantEmail) : null, flag(body.remindersInApp), auth.userId)
    );
  }

  // Messagerie d'équipe (19/10/2026) : ouverte à tous les forfaits, donc son interrupteur aussi.
  if (body.messagesPush !== undefined) {
    statements.push(env.DB.prepare(`UPDATE users SET notif_messages_enabled = ? WHERE id = ?`).bind(body.messagesPush ? 1 : 0, auth.userId));
  }

  await env.DB.batch(statements);

  return getAlerts(env, auth);
}
