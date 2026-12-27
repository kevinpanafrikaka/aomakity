import type { AuthedUser, Env, Plan } from "./types";

function generateCode(): string {
  // Lisible à voix haute/à retaper (pas de 0/O ni 1/I/L), 8 caractères.
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (const byte of crypto.getRandomValues(new Uint8Array(8))) code += alphabet[byte % alphabet.length];
  return code;
}

interface PromoCodeRow {
  plan: Plan;
  duration_days: number;
  max_uses: number;
  uses: number;
  ends_at: string | null;
}

type Unusable = "not_found" | "already_used" | "expired";

const DAY_MS = 24 * 60 * 60 * 1000;

// Codes réutilisables (13/10/2026) : un code est utilisable tant qu'il reste des utilisations (uses < max_uses)
// et que sa date de fin (ends_at, facultative) n'est pas passée. "already_used" = plus aucune utilisation libre.
function unusableReason(row: PromoCodeRow | null): Unusable | null {
  if (!row) return "not_found";
  if (row.ends_at && Date.parse(row.ends_at) <= Date.now()) return "expired";
  if (row.uses >= row.max_uses) return "already_used";
  return null;
}

// Fin de l'accès offert : la date fixe du code si elle existe (ex. fin de la phase de test), sinon maintenant + durée.
function periodEnd(row: PromoCodeRow): string {
  return row.ends_at ?? new Date(Date.now() + row.duration_days * DAY_MS).toISOString();
}

function daysLeft(row: PromoCodeRow): number {
  return row.ends_at ? Math.max(1, Math.ceil((Date.parse(row.ends_at) - Date.now()) / DAY_MS)) : row.duration_days;
}

async function readCode(env: Env, code: string): Promise<PromoCodeRow | null> {
  return env.DB.prepare(`SELECT plan, duration_days, max_uses, uses, ends_at FROM promo_codes WHERE code = ?`).bind(code).first<PromoCodeRow>();
}

// Vérification publique (la personne n'est pas encore connectée quand elle arrive sur le lien) : aucune information
// sensible dans la réponse, juste de quoi afficher « forfait Entreprise offert pendant N jours ».
export async function checkPromoCode(env: Env, code: string): Promise<Response> {
  const row = await readCode(env, code.toUpperCase());
  const reason = unusableReason(row);
  if (reason || !row) return Response.json({ ok: true, valid: false, reason: reason ?? "not_found" });
  return Response.json({ ok: true, valid: true, plan: row.plan, durationDays: daysLeft(row), endsAt: row.ends_at });
}

function fail(status: number, code: string, message: string): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

// Même activation que le webhook ChapChapPay (activateSubscription dans webhook.ts). Réservation atomique en deux
// temps : une ligne par compte dans promo_redemptions (clé primaire : un compte ne profite qu'une fois d'un même
// code), puis uses + 1 seulement s'il reste une place — sinon on annule la réservation.
export async function redeemPromoCode(env: Env, auth: AuthedUser, code: string): Promise<Response> {
  const normalized = code.toUpperCase();
  const row = await readCode(env, normalized);
  const reason = unusableReason(row);
  if (reason === "not_found" || !row) return fail(404, "not_found", "Code promotionnel introuvable");
  if (reason === "expired") return fail(409, "expired", "Ce code n'est plus valable");
  if (reason === "already_used") return fail(409, "already_used", "Ce code a déjà été utilisé");

  const mine = await env.DB.prepare(`SELECT 1 FROM promo_redemptions WHERE code = ? AND user_id = ?`).bind(normalized, auth.userId).first();
  if (mine) return fail(409, "already_redeemed", "Tu as déjà utilisé ce code");

  // Un code offert ne doit jamais raccourcir ni rétrograder un abonnement en cours (payé ou offert).
  const current = await env.DB.prepare(`SELECT status, current_period_end FROM subscriptions WHERE user_id = ?`)
    .bind(auth.userId)
    .first<{ status: string; current_period_end: string }>();
  if (current && current.status !== "expired" && Date.parse(current.current_period_end) > Date.now()) {
    return fail(409, "already_subscribed", "Tu as déjà un abonnement en cours");
  }

  // Mêmes conditions que pour un abonnement payé (aom-plans.ts) : email vérifié, et pour Entreprise, profil
  // Organisation complet — un accès offert ne doit pas être plus facile à obtenir qu'un accès payé.
  const verifiedRes = await env.USER.fetch(`https://internal/internal/email-verified?userId=${auth.userId}`, {
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
  });
  const { verified } = await verifiedRes.json<{ verified: boolean }>();
  if (!verified) return fail(403, "email_not_verified", "Vérifie ton email avant d'activer ce code");
  if (row.plan === "entreprise") {
    const orgRes = await env.USER.fetch(`https://internal/internal/organisation-complete?userId=${auth.userId}`, {
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
    });
    const { complete } = await orgRes.json<{ complete: boolean }>();
    if (!complete) return fail(403, "organisation_incomplete", "Décris ton organisation avant d'activer ce code");
  }

  const reserved = await env.DB.prepare(`INSERT OR IGNORE INTO promo_redemptions (code, user_id) VALUES (?, ?)`).bind(normalized, auth.userId).run();
  if (!reserved.meta.changes) return fail(409, "already_redeemed", "Tu as déjà utilisé ce code");
  const claim = await env.DB.prepare(
    `UPDATE promo_codes SET uses = uses + 1 WHERE code = ? AND uses < max_uses AND (ends_at IS NULL OR ends_at > ?)`
  )
    .bind(normalized, new Date().toISOString())
    .run();
  if (!claim.meta.changes) {
    // La dernière place a été prise entre la lecture et l'écriture (ou le code vient d'expirer).
    await env.DB.prepare(`DELETE FROM promo_redemptions WHERE code = ? AND user_id = ?`).bind(normalized, auth.userId).run();
    return fail(409, "already_used", "Ce code a déjà été utilisé");
  }

  // auto_renew = 0 : un forfait offert ne débite jamais le solde AOM à sa fin.
  const currentPeriodEnd = periodEnd(row);
  await env.DB.prepare(
    `INSERT INTO subscriptions (id, user_id, plan, status, current_period_end) VALUES (?, ?, ?, 'active', ?)
     ON CONFLICT(user_id) DO UPDATE SET plan = excluded.plan, status = 'active', cancelled_at = NULL, auto_renew = 0, current_period_end = excluded.current_period_end, updated_at = datetime('now')`
  )
    .bind(crypto.randomUUID(), auth.userId, row.plan, currentPeriodEnd)
    .run();

  await env.USER.fetch("https://internal/internal/set-plan", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ userId: auth.userId, plan: row.plan }),
  });

  return Response.json({ ok: true, plan: row.plan, currentPeriodEnd });
}

export interface CreatePromoBody {
  plan?: string;
  durationDays?: number;
  note?: string;
  code?: string;
  maxUses?: number;
  endsOn?: string; // AAAA-MM-JJ : accès offert jusqu'à la fin de cette journée (UTC = heure de Conakry)
}

// Onglet admin « Abonnements » — api-gateway a déjà vérifié l'admin en amont (voir admin-guard.ts), comme pour
// /sources de collector : pas de contrôle supplémentaire ici.
export async function createPromoCode(env: Env, body: CreatePromoBody): Promise<Response> {
  if (body.plan !== "pro" && body.plan !== "entreprise") return fail(400, "bad_request", "plan doit être 'pro' ou 'entreprise'");

  const maxUses = body.maxUses === undefined ? 1 : Number(body.maxUses);
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 10000) return fail(400, "bad_request", "maxUses doit être un entier entre 1 et 10 000");

  let endsAt: string | null = null;
  let durationDays = Number(body.durationDays);
  if (body.endsOn) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.endsOn)) return fail(400, "bad_request", "endsOn doit être au format AAAA-MM-JJ");
    endsAt = new Date(`${body.endsOn}T23:59:59Z`).toISOString();
    if (Number.isNaN(Date.parse(endsAt)) || Date.parse(endsAt) <= Date.now()) return fail(400, "bad_request", "endsOn doit être une date à venir");
    durationDays = Math.ceil((Date.parse(endsAt) - Date.now()) / DAY_MS);
  } else if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 730) {
    return fail(400, "bad_request", "durationDays doit être un entier entre 1 et 730");
  }

  const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) || null : null;

  let code: string;
  if (body.code) {
    // Code choisi (ex. TESTNOV2026) : 4 à 16 lettres ou chiffres, comme l'accepte la route publique de la passerelle.
    code = body.code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,16}$/.test(code)) return fail(400, "bad_request", "Le code doit faire 4 à 16 lettres ou chiffres");
    const exists = await env.DB.prepare(`SELECT 1 FROM promo_codes WHERE code = ?`).bind(code).first();
    if (exists) return fail(409, "code_taken", "Ce code existe déjà");
  } else {
    code = generateCode();
    // Collision quasi impossible (31^8) mais vérifiée quand même avant d'écrire.
    for (let i = 0; i < 5; i++) {
      const exists = await env.DB.prepare(`SELECT 1 FROM promo_codes WHERE code = ?`).bind(code).first();
      if (!exists) break;
      code = generateCode();
    }
  }

  await env.DB.prepare(`INSERT INTO promo_codes (code, plan, duration_days, note, max_uses, ends_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(code, body.plan, durationDays, note, maxUses, endsAt)
    .run();
  return Response.json({ ok: true, code, plan: body.plan, duration_days: durationDays, note, max_uses: maxUses, uses: 0, ends_at: endsAt });
}

export async function listPromoCodes(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT p.code, p.plan, p.duration_days, p.note, p.created_at, p.max_uses, p.uses, p.ends_at,
       (SELECT r.user_id FROM promo_redemptions r WHERE r.code = p.code ORDER BY r.redeemed_at DESC LIMIT 1) AS last_user_id,
       (SELECT MAX(r.redeemed_at) FROM promo_redemptions r WHERE r.code = p.code) AS last_redeemed_at
     FROM promo_codes p ORDER BY p.created_at DESC LIMIT 200`
  ).all();
  return Response.json({ ok: true, codes: results });
}
