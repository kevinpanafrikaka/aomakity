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
  // Inscription : planche fournie par Kevin (01/01/2027), découpée, 160 px ; les deux dernières lignes existaient déjà.
  boussole: "inscription/boussole",
  recherche: "inscription/recherche",
  independant: "inscription/independant",
  ong: "inscription/ong",
  public: "inscription/public",
  groupement: "inscription/groupement",
  cible: "inscription/cible",
  conakry: "inscription/conakry",
  nimba: "inscription/nimba",
  // Menu de l'espace soumissionnaire, cadeau du Solde, candidature déposée : planche fournie par Kevin (02/01/2027), découpée, 128 px.
  cadeau: "menu/cadeau",
  accueil: "menu/accueil",
  favoris: "menu/favoris",
  projets: "menu/projets",
  world: "menu/world",
  awards: "menu/awards",
  radar: "menu/radar",
  messages: "menu/messages",
  candidature: "menu/candidature",
  // Boutons d'action des cartes, filtres, export, recherche : planche fournie par Kevin (02/01/2027), découpée, 128 px.
  vues: "actions/vues",
  enregistrer: "actions/enregistrer",
  enregistre: "actions/enregistre",
  telecharger: "actions/telecharger",
  partager: "actions/partager",
  ouvrir: "actions/ouvrir",
  filtres: "actions/filtres",
  tableau: "actions/tableau",
  loupe: "actions/loupe",
  annonce: "notifications/annonce",
  cloture: "notifications/cloture",
  verification: "organisation/verification",
};

export type CardIconName = keyof typeof FILES;

export function CardIcon({ name, className = "h-5 w-5" }: { name: CardIconName; className?: string }) {
  return <img src={`/brand/${FILES[name]}.webp`} alt="" width={20} height={20} className={`${className} shrink-0 object-contain`} />;
}

const TYPES: Record<string, CardIconName> = { Fournitures: "fournitures", Travaux: "travaux", Services: "services", Consultance: "consultance" };

// Icône d'un type de marché ; un type inconnu prend celle des services.
export const typeIcon = (type: string): CardIconName => TYPES[type] ?? "services";

// Même icône sous forme de composant, pour les menus et les tuiles qui attendent un composant d'icône.
export const iconOf = (name: CardIconName) =>
  function MenuIcon({ className = "" }: { className?: string }) {
    return <CardIcon name={name} className={`${className} scale-115`} />;
  };
