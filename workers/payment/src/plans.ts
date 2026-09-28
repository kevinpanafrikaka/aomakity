import type { Plan } from "./types";

// Prix verrouillés (voir Cahier des Charges §"Pricing") — Pro 79 000 GNF/mois volontairement
// padé au-dessus du chiffre rond 75 000 pour couvrir commissions+taxes, idem Entreprise.
export const PLAN_PRICES: Record<Plan, number> = {
  pro: 79000,
  entreprise: 159000,
};

export const CURRENT_PERIOD_DAYS = 30;
