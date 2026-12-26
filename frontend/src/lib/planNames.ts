// Noms affichés des forfaits (décision de Kevin du 26/12/2026). Le code et la base gardent « pro » et
// « entreprise » : seuls les libellés vus par les utilisateurs changent.
// Nakry = alertes pour les appels d'offres de Conakry ; Nimba = toute la Guinée et l'international.
export const PLAN_NAMES: Record<string, string> = { free: "Free", pro: "Nakry", entreprise: "Nimba" };

export const planName = (plan: string | null | undefined): string => (plan ? PLAN_NAMES[plan] ?? plan : "Free");
