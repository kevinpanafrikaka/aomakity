import type { Period, Plan } from "./types";

// Prix décidés par Kevin le 26/12/2026 : Nakry (pro) 55 000, Nimba (entreprise) 110 000 GNF par mois.
// La durée longue (« annual » en base) offre un mois : 12 mois pour Nakry (605 000), mais 6 MOIS pour Nimba (550 000),
// car Chariow refuse tout prix au-dessus de 999 999 GNF (décision de Kevin, option B du 26/12/2026). La valeur
// « annual » est gardée en base pour Nimba afin de ne pas reconstruire la table des transactions (CHECK monthly/annual).

export const PLAN_PRICES: Record<Plan, Record<Period, number>> = {
  pro: { monthly: 55000, annual: 605000 },
  entreprise: { monthly: 110000, annual: 550000 }, // durée longue = 6 mois (voir plus haut)
};

const LONG_DAYS: Record<Plan, number> = { pro: 365, entreprise: 183 };

export function periodDays(plan: Plan, period: Period): number {
  return period === "annual" ? LONG_DAYS[plan] : 30;
}

export function periodLabel(plan: Plan, period: Period): string {
  if (period === "monthly") return "mensuel";
  return plan === "entreprise" ? "semestriel" : "annuel";
}
