import type { Period, Plan } from "./types";

// Prix décidés par Kevin le 26/12/2026 : Nakry (pro) 55 000, Nimba (entreprise) 110 000 GNF par mois ; l'annuel offre un mois.

export const PLAN_PRICES: Record<Plan, Record<Period, number>> = {
  pro: { monthly: 55000, annual: 605000 },
  entreprise: { monthly: 110000, annual: 1210000 }, // annuel Nimba : au-dessus de la limite Chariow (999 999), décision de Kevin attendue
};

export const PERIOD_DAYS: Record<Period, number> = { monthly: 30, annual: 365 };

export const PERIOD_LABELS: Record<Period, string> = { monthly: "mensuel", annual: "annuel" };
