// Listes du formulaire de profil (docs/formulaire-profil.md). Le serveur (workers/user/src/profile-options.ts)
// revalide chaque valeur : cette copie ne sert qu'à afficher les choix.

export interface Option {
  value: string;
  label: string;
}

export const JOB_ROLES: Option[] = [
  { value: "dirigeant", label: "Dirigeant ou gérant" },
  { value: "commercial", label: "Responsable commercial" },
  { value: "marches_publics", label: "Responsable des marchés publics" },
  { value: "consultant", label: "Consultant indépendant" },
  { value: "autre", label: "Autre" },
];

export const USAGE_MODES: Option[] = [
  { value: "entreprise", label: "Répondre aux appels d'offres au nom d'une entreprise" },
  { value: "independant", label: "Répondre aux appels d'offres en indépendant" },
  { value: "ong_cabinet", label: "Répondre aux appels d'offres pour une ONG ou un cabinet" },
  { value: "veille", label: "Surveiller le marché seulement" },
];

export const SECTORS = [
  "BTP & Construction",
  "Fournitures & Équipements",
  "Services & Conseil",
  "Santé",
  "Éducation & Formation",
  "Agriculture & Environnement",
  "Énergie & Mines",
  "Transport & Logistique",
  "Télécoms & Numérique",
  "Finance & Banque",
  "Administration publique & Gouvernance",
  "ONG & Coopération internationale",
  "Autre",
];

export const REGIONS = ["Conakry", "Boké", "Kindia", "Mamou", "Labé", "Faranah", "Kankan", "Nzérékoré"];

export const MARKET_TYPES: { value: string; label: string; hint: string }[] = [
  { value: "Fournitures", label: "Fournitures", hint: "achat de biens à livrer : matériel, équipements, médicaments" },
  { value: "Travaux", label: "Travaux", hint: "construction, réhabilitation, forage" },
  { value: "Services", label: "Services", hint: "prestations courantes : gardiennage, nettoyage, transport" },
  { value: "Consultance", label: "Consultance", hint: "études, audits, formation, assistance technique" },
];

export const MARKET_SIZES: Option[] = [
  { value: "petits", label: "Petits marchés" },
  { value: "moyens", label: "Marchés moyens" },
  { value: "grands", label: "Grands marchés" },
  { value: "tous", label: "Tous" },
];

export const EXPERIENCES: Option[] = [
  { value: "aucune", label: "Aucune" },
  { value: "quelques", label: "Quelques marchés" },
  { value: "regulier", label: "Régulièrement" },
];

export const REFERRAL_SOURCES: Option[] = [
  { value: "reseaux_sociaux", label: "Réseaux sociaux" },
  { value: "bouche_a_oreille", label: "Bouche à oreille" },
  { value: "recherche", label: "Recherche internet" },
  { value: "autre", label: "Autre" },
];

// « Ville » = préfecture ; Conakry, une seule préfecture, est détaillé par communes.
export const CITIES: Record<string, string[]> = {
  Conakry: ["Kaloum", "Dixinn", "Matam", "Matoto", "Ratoma", "Kassa", "Gbessia", "Tombolia", "Lambanyi", "Sonfonia", "Kagbélen", "Sanoyah", "Manéah"],
  Boké: ["Boké", "Boffa", "Fria", "Gaoual", "Koundara"],
  Kindia: ["Kindia", "Coyah", "Dubréka", "Forécariah", "Télimélé"],
  Mamou: ["Mamou", "Dalaba", "Pita"],
  Labé: ["Labé", "Koubia", "Lélouma", "Mali", "Tougué"],
  Faranah: ["Faranah", "Dabola", "Dinguiraye", "Kissidougou"],
  Kankan: ["Kankan", "Kérouané", "Kouroussa", "Mandiana", "Siguiri"],
  Nzérékoré: ["Nzérékoré", "Beyla", "Guéckédou", "Lola", "Macenta", "Yomou"],
};

// « Statut » = forme juridique OHADA (13/10/2026), mêmes valeurs que workers/user/src/profile-options.ts.
export const ORG_TYPES: Option[] = [
  { value: "sarlu", label: "SARLU · Société à responsabilité limitée unipersonnelle" },
  { value: "sarl", label: "SARL · Société à responsabilité limitée" },
  { value: "individuelle", label: "Entreprise individuelle" },
  { value: "entreprenant", label: "Entreprenant (statut OHADA)" },
  { value: "sa", label: "SA · Société anonyme" },
  { value: "sau", label: "SAU · Société anonyme unipersonnelle" },
  { value: "sas", label: "SAS · Société par actions simplifiée" },
  { value: "sasu", label: "SASU · Société par actions simplifiée unipersonnelle" },
  { value: "snc", label: "SNC · Société en nom collectif" },
  { value: "scs", label: "SCS · Société en commandite simple" },
  { value: "gie", label: "GIE · Groupement d'intérêt économique" },
  { value: "succursale", label: "Succursale d'une société étrangère" },
  { value: "association", label: "Association ou ONG" },
  { value: "autre", label: "Autre" },
];

export const COMPANY_SIZES: Option[] = [
  { value: "1-5", label: "1 à 5" },
  { value: "6-20", label: "6 à 20" },
  { value: "21-50", label: "21 à 50" },
  { value: "51-200", label: "51 à 200" },
  { value: "200+", label: "Plus de 200" },
];
