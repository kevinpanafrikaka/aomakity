import type { Period, Plan } from "./types";

// Prix verrouillés (voir Cahier des Charges §"Pricing" et CLAUDE.md). Le mensuel est volontairement
// au-dessus du chiffre rond (75 000 pour Pro) pour couvrir commissions et taxes ; l'annuel offre un mois.
export const PLAN_PRICES: Record<Plan, Record<Period, number>> = {
  pro: { monthly: 79000, annual: 869000 },
  entreprise: { monthly: 159000, annual: 1749000 },
};

export const PERIOD_DAYS: Record<Period, number> = { monthly: 30, annual: 365 };

export const PERIOD_LABELS: Record<Period, string> = { monthly: "mensuel", annual: "annuel" };
