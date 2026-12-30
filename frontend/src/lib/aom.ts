// Points AOM (décisions de Kevin du 27/12/2026) : 1 AOM = 10 000 GNF, demi-points acceptés (Nakry = 5,5), 4 packs vendus sur
// Chariow. L'API compte en dixièmes d'AOM pour rester en nombres entiers : on convertit ici, à l'entrée.
// Prix : workers/payment/src/aom-orders.ts (packs), plans.ts (forfaits) et workers/issuer/src/aom.ts (publication).
export const GNF_PER_AOM = 10_000;
export const PUBLISH_COST = 25; // une tranche de 15 jours

export interface Pack { base: number; bonus: number; total: number; price: number }
const pack = (base: number, bonus: number, price: number): Pack => ({ base, bonus, total: base + bonus, price });
export const PACKS: Pack[] = [pack(6, 0, 60_000), pack(15, 0, 150_000), pack(30, 3, 300_000), pack(100, 10, 990_000)];

export const gnf = (value: number) => value.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");
export const aom = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 1 }).replace(/\u202f|\u00a0/g, " ");

// Recharge la moins chère qui donne au moins `need` AOM (programmation dynamique) ; à prix égal, le moins de packs.
export function cheapest(need: number): Pack[] {
  const target = Math.max(0, Math.ceil(need));
  const best: Pack[][] = [[]];
  const cost = (list: Pack[]) => list.reduce((sum, p) => sum + p.price, 0);
  for (let n = 1; n <= target; n++) {
    best[n] = PACKS.map((p) => [...best[Math.max(0, n - p.total)]!, p]).reduce((a, b) =>
      cost(b) < cost(a) || (cost(b) === cost(a) && b.length < a.length) ? b : a
    );
  }
  return best[target]!;
}

// Cadeau de lancement : 20 AOM par entreprise vérifiée, versé à partir du 12/01, comptes créés jusqu'au 07/02/2027 (heure de Conakry = UTC).
// Le serveur décide (vars AOM_GIFT_* de payment) ; ces dates ne servent qu'à l'affichage des pages publiques.
export const GIFT_AOM = 20;
const GIFT_START = Date.UTC(2027, 0, 12);
const GIFT_END = Date.UTC(2027, 1, 8);
export const giftAnnounced = (now = Date.now()) => now < GIFT_END;
export const giftOpen = (now = Date.now()) => now >= GIFT_START && now < GIFT_END;
