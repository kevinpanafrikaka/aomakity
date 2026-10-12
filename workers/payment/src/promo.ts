import type { AuthedUser, Env, Plan } from "./types";

function generateCode(): string {
  // Lisible à voix haute/à retaper (pas de 0/O ni 1/I/L), 8 caractères.
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (const byte of crypto.getRandomValues(new Uint8Array(8))) code += alphabet[byte % alphabet.length];
  return code;
}

interface PromoCodeRow {
  code: string;
  plan: Plan;
  duration_days: number;
  note: string | null;
  created_at: string;
  redeemed_by: string | null;
  redeemed_at: string | null;
}

// Lien promotionnel (12/10/2026, option B, demande de Kevin) : vérification publique (le consultant n'est pas
// encore connecté quand il arrive sur le lien), donc aucune information sensible dans la réponse — juste de quoi
// afficher « 2 mois de forfait Entreprise offerts » avant de l'envoyer s'inscrire.
export async function checkPromoCode(env: Env, code: string): Promise<Response> {
  const row = await env.DB.prepare(`SELECT plan, duration_days, redeemed_by FROM promo_codes WHERE code = ?`)
    .bind(code.toUpperCase())
    .first<Pick<PromoCodeRow, "plan" | "duration_days" | "redeemed_by">>();
  if (!row) return Response.json({ ok: true, valid: false, reason: "not_found" });
  if (row.redeemed_by) return Response.json({ ok: true, valid: false, reason: "already_used" });
  return Response.json({ ok: true, valid: true, plan: row.plan, durationDays: row.duration_days });
}

// Même activation que le webhook ChapChapPay (activateSubscription dans webhook.ts), mais la période part toujours
// de maintenant — un consultant qui redeem un code n'a par construction pas d'abonnement payant en cours à
// prolonger, contrairement au renouvellement normal. Code marqué utilisé dans la même transaction D1 (UPDATE ...
// WHERE redeemed_by IS NULL) pour empêcher deux redeem simultanés du même code à usage unique.
export async function redeemPromoCode(env: Env, auth: AuthedUser, code: string): Promise<Response> {
  const normalized = code.toUpperCase();
  const row = await env.DB.prepare(`SELECT plan, duration_days, redeemed_by FROM promo_codes WHERE code = ?`)
    .bind(normalized)
    .first<Pick<PromoCodeRow, "plan" | "duration_days" | "redeemed_by">>();
  if (!row) return Response.json({ ok: false, error: { code: "not_found", message: "Code promotionnel introuvable" } }, { status: 404 });
  if (row.redeemed_by) return Response.json({ ok: false, error: { code: "already_used", message: "Ce code a déjà été utilisé" } }, { status: 409 });

  // Mêmes conditions que pour un abonnement payé (initiate.ts §CDC 5.1) : email vérifié, et pour Entreprise, profil
  // Organisation complet — un accès offert ne doit pas être plus facile à obtenir qu'un accès payé.
  const verifiedRes = await env.USER.fetch(`https://internal/internal/email-verified?userId=${auth.userId}`, {
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
  });
  const { verified } = await verifiedRes.json<{ verified: boolean }>();
  if (!verified) {
    return Response.json({ ok: false, error: { code: "email_not_verified", message: "Vérifie ton email avant d'activer ce code" } }, { status: 403 });
  }
  if (row.plan === "entreprise") {
    const orgRes = await env.USER.fetch(`https://internal/internal/organisation-complete?userId=${auth.userId}`, {
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
    });
    const { complete } = await orgRes.json<{ complete: boolean }>();
    if (!complete) {
      return Response.json({ ok: false, error: { code: "organisation_incomplete", message: "Décris ton organisation avant d'activer ce code" } }, { status: 403 });
    }
  }

  const claim = await env.DB.prepare(`UPDATE promo_codes SET redeemed_by = ?, redeemed_at = datetime('now') WHERE code = ? AND redeemed_by IS NULL`)
    .bind(auth.userId, normalized)
    .run();
  if (!claim.meta.changes) {
    // Un autre onglet/appareil l'a utilisé entre la lecture et l'écriture ci-dessus.
    return Response.json({ ok: false, error: { code: "already_used", message: "Ce code a déjà été utilisé" } }, { status: 409 });
  }

  const currentPeriodEnd = new Date(Date.now() + row.duration_days * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare(
    `INSERT INTO subscriptions (id, user_id, plan, status, current_period_end) VALUES (?, ?, ?, 'active', ?)
     ON CONFLICT(user_id) DO UPDATE SET plan = excluded.plan, status = 'active', cancelled_at = NULL, current_period_end = excluded.current_period_end, updated_at = datetime('now')`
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

// Onglet admin « Abonnements » — api-gateway a déjà vérifié l'admin en amont (voir admin-guard.ts), comme pour
// /sources de collector : pas de contrôle supplémentaire ici.
export async function createPromoCode(env: Env, body: { plan?: string; durationDays?: number; note?: string }): Promise<Response> {
  if (body.plan !== "pro" && body.plan !== "entreprise") {
    return Response.json({ ok: false, error: { code: "bad_request", message: "plan doit être 'pro' ou 'entreprise'" } }, { status: 400 });
  }
  const durationDays = Number(body.durationDays);
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 730) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "durationDays doit être un entier entre 1 et 730" } }, { status: 400 });
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) || null : null;

  let code = generateCode();
  // Collision quasi impossible (32^8) mais vérifiée quand même avant d'écrire.
  for (let i = 0; i < 5; i++) {
    const exists = await env.DB.prepare(`SELECT 1 FROM promo_codes WHERE code = ?`).bind(code).first();
    if (!exists) break;
    code = generateCode();
  }

  await env.DB.prepare(`INSERT INTO promo_codes (code, plan, duration_days, note) VALUES (?, ?, ?, ?)`).bind(code, body.plan, durationDays, note).run();
  return Response.json({ ok: true, code, plan: body.plan, durationDays, note });
}

export async function listPromoCodes(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT code, plan, duration_days, note, created_at, redeemed_by, redeemed_at FROM promo_codes ORDER BY created_at DESC LIMIT 200`
  ).all();
  return Response.json({ ok: true, codes: results });
}
