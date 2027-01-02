// Publicités du panneau de droite, montrées aux comptes gratuits seulement (02/01/2027, décision de Kevin). Vendues en
// direct à des entreprises guinéennes : une annonce = une ligne ici et son image dans public/pubs/. Tant que la liste est
// vide, l'emplacement présente nos forfaits. Aucun suivi publicitaire, aucune donnée envoyée à l'annonceur.
export interface Ad {
  id: string;
  advertiser: string;
  title: string;
  image: string; // /pubs/<fichier>.webp, format 16:9
  url: string; // https://…
  until: string; // dernier jour d'affichage, AAAA-MM-JJ
}

export const ADS: Ad[] = [];

// Une annonce par jour, à tour de rôle.
export function adOfTheDay(now = new Date()): Ad | null {
  const today = now.toISOString().slice(0, 10);
  const live = ADS.filter((ad) => ad.until >= today);
  return live[Math.floor(now.getTime() / 86_400_000) % live.length] ?? null;
}
