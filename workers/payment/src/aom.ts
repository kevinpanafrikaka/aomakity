import type { AuthedUser, Env } from "./types";

// Points AOM (décisions de Kevin du 27/12/2026) : un seul solde par compte, rempli par 4 packs Chariow (aom-orders.ts) et par
// les 20 AOM offerts au lancement (aom-gift.ts). Il paie les forfaits (aom-plans.ts) et la publication d'appels d'offres
// (worker issuer, routes /internal/aom/*).
//
// Quantités : entiers en DIXIÈMES d'AOM (« units », 5,5 AOM = 55), pour ne jamais garder un nombre à virgule.
// Un AOM ne se transfère pas entre comptes et ne se rembourse pas en argent.

export const UNITS = 10; // dixièmes dans 1 AOM
export const GNF_PER_UNIT = 1_000; // 1 AOM = 10 000 GNF

export type AomReason = "purchase" | "gift" | "subscription" | "renewal" | "publish" | "extend" | "refund";
export type MoveOutcome = "done" | "already" | "insufficient" | "stale";

export interface Move {
  userId: string;
  delta: number; // en dixièmes d'AOM, négatif pour un débit
  reason: AomReason;
  ref: string; // unique par motif : un même achat, cadeau ou débit ne passe qu'une fois
  label?: string;
}

export function log(level: "info" | "warn" | "error", message: string, extra: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ level, worker: "payment", feature: "aom", message, ...extra }));
}

export function fail(status: number, code: string, message: string, extra: Record<string, unknown> = {}): Response {
  return Response.json({ ok: false, error: { code, message }, ...extra }, { status });
}

// « 5,5 » pour 55 dixièmes, « 20 » pour 200.
export function formatAom(units: number): string {
  return (units / UNITS).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
}

// Mouvement du solde. Les trois requêtes forment une transaction D1 : si l'une échoue, aucune ne s'applique.
//   - (reason, ref) déjà au journal → contrainte UNIQUE → « already » ;
//   - solde qui deviendrait négatif → contrainte CHECK → « insufficient ».
// `before` ajoute d'autres écritures à la même transaction (cadeau de lancement, forfait payé). Une de ces écritures peut
// refuser le tout en violant une contrainte NOT NULL (« stale » : la situation a changé depuis la lecture, voir aom-plans.ts).
export async function move(env: Env, m: Move, before: D1PreparedStatement[] = []): Promise<MoveOutcome> {
  if (!Number.isInteger(m.delta) || m.delta === 0) throw new Error(`Mouvement AOM invalide : ${m.delta}`);
  try {
    await env.DB.batch([
      ...before,
      env.DB.prepare(`INSERT OR IGNORE INTO aom_accounts (user_id) VALUES (?)`).bind(m.userId),
      env.DB.prepare(`INSERT INTO aom_ledger (id, user_id, delta, reason, ref, label) VALUES (?, ?, ?, ?, ?, ?)`).bind(
        crypto.randomUUID(),
        m.userId,
        m.delta,
        m.reason,
        m.ref,
        m.label?.slice(0, 200) ?? null
      ),
      env.DB.prepare(`UPDATE aom_accounts SET balance = balance + ?, updated_at = datetime('now') WHERE user_id = ?`).bind(m.delta, m.userId),
    ]);
    return "done";
  } catch (err) {
    const message = String(err);
    if (/UNIQUE constraint failed/i.test(message)) return "already";
    if (/CHECK constraint failed/i.test(message) && m.delta < 0) return "insufficient";
    if (/NOT NULL constraint failed/i.test(message) && before.length) return "stale";
    throw err;
  }
}

// Rend un débit (publication ratée chez nous). Le montant vient du journal, pas de l'appelant. Sans effet si le
// débit n'a jamais eu lieu ou a déjà été rendu : peut donc être appelé sans risque après une réponse perdue.
export async function refundMove(env: Env, reason: "publish" | "extend", ref: string): Promise<number> {
  const debit = await env.DB.prepare(`SELECT user_id, delta, label FROM aom_ledger WHERE reason = ? AND ref = ? AND delta < 0`)
    .bind(reason, ref)
    .first<{ user_id: string; delta: number; label: string | null }>();
  if (!debit) return 0;
  const outcome = await move(env, {
    userId: debit.user_id,
    delta: -debit.delta,
    reason: "refund",
    ref: `${reason}:${ref}`,
    label: debit.label ?? undefined,
  });
  return outcome === "done" ? -debit.delta : 0;
}

export async function balanceOf(env: Env, userId: string): Promise<number> {
  const row = await env.DB.prepare(`SELECT balance FROM aom_accounts WHERE user_id = ?`).bind(userId).first<{ balance: number }>();
  return row?.balance ?? 0;
}

export function notEnough(needed: number, have: number): Response {
  return fail(402, "not_enough_aom", `Il te manque ${formatAom(needed - have)} AOM. Recharge ton solde pour continuer.`, { needed, have });
}

// GET /aom : solde et 50 derniers mouvements (page « Mon solde »).
export async function getWallet(env: Env, auth: AuthedUser): Promise<Response> {
  const [balance, moves] = await Promise.all([
    balanceOf(env, auth.userId),
    env.DB.prepare(`SELECT id, delta, reason, label, created_at FROM aom_ledger WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50`)
      .bind(auth.userId)
      .all(),
  ]);
  return Response.json({ ok: true, balance, moves: moves.results });
}

// Routes /internal/aom/* appelées par le worker issuer (Service Binding). payment n'a pas d'adresse publique et api-gateway ne
// transmet que des chemins /api/payment/* listés un par un : ces routes ne sont pas joignables depuis Internet.
export async function internalAom(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method === "GET" && url.pathname === "/internal/aom/balance") {
    const userId = url.searchParams.get("userId");
    if (!userId) return fail(400, "bad_request", "userId requis");
    return Response.json({ ok: true, balance: await balanceOf(env, userId) });
  }
  if (request.method === "POST" && url.pathname === "/internal/aom/debit") {
    const b = await request.json<{ userId?: string; units?: number; reason?: string; ref?: string; label?: string }>().catch(() => null);
    if (!b?.userId || !b.ref || !Number.isInteger(b.units) || (b.units as number) <= 0 || (b.reason !== "publish" && b.reason !== "extend")) {
      return fail(400, "bad_request", "userId, units, reason (publish ou extend) et ref requis");
    }
    const outcome = await move(env, { userId: b.userId, delta: -(b.units as number), reason: b.reason, ref: b.ref, label: b.label });
    return Response.json({ ok: outcome !== "insufficient", outcome, balance: await balanceOf(env, b.userId) });
  }
  if (request.method === "POST" && url.pathname === "/internal/aom/refund") {
    const b = await request.json<{ reason?: string; ref?: string }>().catch(() => null);
    if (!b?.ref || (b.reason !== "publish" && b.reason !== "extend")) return fail(400, "bad_request", "reason et ref requis");
    return Response.json({ ok: true, refunded: await refundMove(env, b.reason, b.ref) });
  }
  return fail(404, "not_found", "Route inconnue");
}
