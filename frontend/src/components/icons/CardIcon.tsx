// Icônes des cartes d'appel d'offres : planche fournie par Kevin (30/12/2026), découpée, 96 px. « region », « emetteur »
// et « pieces » reprennent des images déjà présentes (Organisation, Notifications). Affichées à 20 px : plus petit, la 3D ne se lit plus.
const FILES = {
  fournitures: "cartes/fournitures",
  travaux: "cartes/travaux",
  services: "cartes/services",
  consultance: "cartes/consultance",
  secteur: "cartes/secteur",
  limite: "cartes/limite",
  exigences: "cartes/exigences",
  minuteur: "cartes/minuteur",
  resume: "cartes/resume",
  region: "organisation/siege",
  emetteur: "organisation",
  pieces: "notifications/evaluer",
  // Cadres « Image » et « Dossier PDF » du formulaire d'AO (160 px, affichées à 56 px).
  image: "formulaire/image",
  dossier: "formulaire/dossier",
};

export type CardIconName = keyof typeof FILES;

export function CardIcon({ name, className = "h-5 w-5" }: { name: CardIconName; className?: string }) {
  return <img src={`/brand/${FILES[name]}.webp`} alt="" width={20} height={20} className={`${className} shrink-0 object-contain`} />;
}

const TYPES: Record<string, CardIconName> = { Fournitures: "fournitures", Travaux: "travaux", Services: "services", Consultance: "consultance" };

// Icône d'un type de marché ; un type inconnu prend celle des services.
export const typeIcon = (type: string): CardIconName => TYPES[type] ?? "services";
