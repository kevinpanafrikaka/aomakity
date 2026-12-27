import { fail } from "./http";
import type { Env } from "./types";

// Prix d'une publication en points AOM (décisions de Kevin du 27/12/2026, remplacent les crédits du 25/12).
// - 25 AOM par tranche de 15 jours, comptés de la publication à la date limite : 15/30/45/60 jours = 25/50/75/100 AOM.
// - Report de la date limite : on paie seulement les tranches ajoutées.
// - Pas de remboursement (annulation comprise). Seule exception : une publication qui échoue chez nous.
// Le solde est celui du compte, le même que pour les forfaits : il vit dans le worker payment (routes /internal/aom/*).

export const SLICE_DAYS = 15;
export const AOM_PER_SLICE = 25;
export const MAX_PUBLICATION_DAYS = 60; // 4 tranches au plus pour un AO (décidé par Kevin : 15 à 60 jours)
const UNITS = 10; // payment compte en dixièmes d'AOM
const DAY_MS = 24 * 3600 * 1000;

// « AAAA-MM-JJ HH:MM » (date limite, heure de Conakry = UTC) ou « AAAA-MM-JJ HH:MM:SS » (datetime() de SQLite) → ms.
export function toMs(value: string): number {
  const [date, time = "00:00"] = value.split(" ");
  return Date.parse(`${date}T${time.length === 5 ? `${time}:00` : time}Z`);
}

// Nombre de jours de publication, compté en jours de calendrier (heure de Conakry = UTC) : publié le 1er avec une date
// limite le 31, c'est 30 jours, quelle que soit l'heure (sinon « 30 jours » choisi à 10 h avec une limite à 23 h 59
// coûterait une tranche de plus). Au moins 1 jour.
export function publicationDays(fromMs: number, deadline: string): number {
  const fromDay = Math.floor(fromMs / DAY_MS);
  const deadlineDay = Math.floor(toMs(deadline.slice(0, 10)) / DAY_MS);
  return Math.max(1, deadlineDay - fromDay);
}

// Devis : tranches nécessaires avec cette date limite, moins celles déjà payées.
export function quote(publishedAtMs: number, deadline: string, paidSlices: number) {
  const days = publicationDays(publishedAtMs, deadline);
  const slices = Math.max(1, Math.ceil(days / SLICE_DAYS));
  return { days, slices, toPay: Math.max(0, slices - paidSlices) * AOM_PER_SLICE, tooLong: days > MAX_PUBLICATION_DAYS };
}

export async function balance(env: Env, userId: string): Promise<number> {
  const res = await env.PAYMENT.fetch(`https://payment/internal/aom/balance?userId=${encodeURIComponent(userId)}`);
  if (!res.ok) throw new Error(`payment /internal/aom/balance : HTTP ${res.status}`);
  return (await res.json<{ balance: number }>()).balance / UNITS;
}

type Reason = "publish" | "extend";
export type Debit = { ok: true; ref: string } | { ok: false; response: Response };

// Débite le solde. Chaque essai a sa propre référence, qui sert ensuite à le rendre si la publication échoue. Une réponse
// perdue peut cacher un débit réussi : on demande alors le remboursement de cette référence (sans effet si rien n'a été débité).
export async function debit(env: Env, userId: string, aom: number, reason: Reason, title: string): Promise<Debit> {
  const ref = crypto.randomUUID();
  try {
    const res = await env.PAYMENT.fetch("https://payment/internal/aom/debit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, units: aom * UNITS, reason, ref, label: title }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json<{ outcome: string; balance: number }>();
    if (data.outcome === "done") return { ok: true, ref };
    if (data.outcome === "insufficient") return { ok: false, response: notEnough(aom, data.balance / UNITS) };
    throw new Error(`réponse inattendue : ${data.outcome}`);
  } catch (err) {
    console.log(JSON.stringify({ level: "error", worker: "issuer", ref, message: `débit AOM : ${String(err)}` }));
    await refund(env, reason, ref);
    return { ok: false, response: fail(503, "payment_unavailable", "Ton solde n'a pas pu être lu. Rien n'a été publié ni retiré. Réessaie dans un instant.") };
  }
}

// Rend un débit. Ne lève jamais d'erreur : un échec est journalisé avec la référence, pour un remboursement à la main.
export async function refund(env: Env, reason: Reason, ref: string): Promise<boolean> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await env.PAYMENT.fetch("https://payment/internal/aom/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, ref }),
      });
      if (res.ok) return true;
    } catch {
      // nouvel essai
    }
  }
  console.log(JSON.stringify({ level: "error", worker: "issuer", reason, ref, message: "Remboursement AOM impossible : à faire à la main" }));
  return false;
}

export function notEnough(needed: number, have: number): Response {
  const missing = (needed - have).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  return fail(402, "not_enough_aom", `Il te manque ${missing} AOM pour cette publication. Recharge ton solde.`, { needed, have });
}

export function tooLong(): Response {
  return fail(400, "too_long", `Une publication dure ${MAX_PUBLICATION_DAYS} jours au plus.`, { maxDays: MAX_PUBLICATION_DAYS });
}
