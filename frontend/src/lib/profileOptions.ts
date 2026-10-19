// Listes du formulaire de profil (docs/formulaire-profil.md). Le serveur (workers/user/src/profile-options.ts)
// revalide chaque valeur : cette copie ne sert qu'à afficher les choix.

export interface Option {
  value: string;
  label: string;
  hint?: string; // phrase d'aide sous le libellé
}

// Listes élargies le 14/10/2026 (décision de Kevin) : les anciennes valeurs restent valides côté serveur.
export const JOB_ROLES: Option[] = [
  { value: "dirigeant", label: "Dirigeant, gérant ou associé" },
  { value: "commercial", label: "Commercial ou développement des affaires" },
  { value: "marches_publics", label: "Responsable des marchés publics ou de la passation" },
  { value: "consultant", label: "Consultant ou expert indépendant" },
  { value: "administratif", label: "Comptable, juriste ou administratif" },
  { value: "ong_institution", label: "Représentant d'une ONG ou d'une institution" },
  { value: "etudiant", label: "Étudiant ou en recherche d'opportunités" },
  { value: "autre", label: "Autre" },
];

export const USAGE_MODES: Option[] = [
  { value: "entreprise", label: "Répondre à des appels d'offres pour mon entreprise", hint: "Je cherche des marchés à gagner." },
  { value: "independant", label: "Répondre en indépendant ou comme consultant", hint: "Missions, expertises, prestations à mon nom." },
  { value: "ong_cabinet", label: "Répondre pour une ONG ou un cabinet", hint: "Consortiums, manifestations d'intérêt, partenariats." },
  { value: "achat", label: "Trouver des fournisseurs ou des prestataires", hint: "Je lance ou je prépare des marchés et je veux repérer des entreprises." },
  { value: "veille", label: "Surveiller le marché", hint: "Veille, concurrence, résultats." },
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
  { value: "sarlu", label: "SARLU", hint: "Société à responsabilité limitée avec un seul associé." },
  { value: "sarl", label: "SARL", hint: "Société à responsabilité limitée, avec plusieurs associés." },
  { value: "individuelle", label: "Entreprise individuelle", hint: "Une personne exerce en son nom propre." },
  { value: "entreprenant", label: "Entreprenant", hint: "Statut simplifié OHADA pour une petite activité." },
  { value: "sa", label: "SA", hint: "Société anonyme, avec des actionnaires." },
  { value: "sau", label: "SAU", hint: "Société anonyme avec un seul actionnaire." },
  { value: "sas", label: "SAS", hint: "Société par actions simplifiée." },
  { value: "sasu", label: "SASU", hint: "Société par actions simplifiée avec un seul associé." },
  { value: "snc", label: "SNC", hint: "Société en nom collectif." },
  { value: "scs", label: "SCS", hint: "Société en commandite simple." },
  { value: "gie", label: "GIE", hint: "Groupement d'intérêt économique : des entreprises qui s'associent pour une activité commune." },
  { value: "succursale", label: "Succursale d'une société étrangère", hint: "Établissement en Guinée d'une société dont le siège est à l'étranger." },
  { value: "association", label: "Association ou ONG", hint: "Organisation à but non lucratif." },
  { value: "autre", label: "Autre", hint: "Mon statut n'est pas dans la liste." },
];

export const COMPANY_SIZES: Option[] = [
  { value: "1-5", label: "1 à 5" },
  { value: "6-20", label: "6 à 20" },
  { value: "21-50", label: "21 à 50" },
  { value: "51-200", label: "51 à 200" },
  { value: "200+", label: "Plus de 200" },
];
