// Noms affichés des forfaits (décision de Kevin du 26/12/2026). Le code et la base gardent « pro » et
// « entreprise » : seuls les libellés vus par les utilisateurs changent.
// Nakry = alertes pour les appels d'offres de Conakry ; Nimba = toute la Guinée. « Free » devient « Gratuit » (26/12/2026).
export const PLAN_NAMES: Record<string, string> = { free: "Gratuit", pro: "Nakry", entreprise: "Nimba" };

export const planName = (plan: string | null | undefined): string => (plan ? PLAN_NAMES[plan] ?? plan : "Gratuit");

// Durée longue (« annual » dans l'API) : 12 mois pour Nakry, 6 mois pour Nimba (limite de prix Chariow, décision
// de Kevin du 26/12/2026). Un mois offert dans les deux cas.
export const LONG_PERIOD: Record<"pro" | "entreprise", { months: number; label: string; adjective: string; unit: string }> = {
  pro: { months: 12, label: "Annuel", adjective: "annuel", unit: "an" },
  entreprise: { months: 6, label: "6 mois", adjective: "semestriel", unit: "6 mois" },
};

export function periodName(plan: string, period: string): string {
  if (period !== "annual") return "mensuel";
  return plan === "entreprise" ? LONG_PERIOD.entreprise.adjective : LONG_PERIOD.pro.adjective;
}

// Prix en AOM (1 AOM = 10 000 GNF) : mêmes montants que workers/payment/src/plans.ts.
export const PLAN_AOM: Record<"pro" | "entreprise", { monthly: number; annual: number }> = {
  pro: { monthly: 5.5, annual: 60.5 },
  entreprise: { monthly: 11, annual: 55 },
};

export const PLAN_ZONES: Record<"pro" | "entreprise", string> = { pro: "Conakry", entreprise: "Toute la Guinée" };

export const periodLength = (plan: "pro" | "entreprise", period: "monthly" | "annual"): string =>
  period === "monthly" ? "1 mois" : `${LONG_PERIOD[plan].months} mois`;
