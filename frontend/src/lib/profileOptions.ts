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

// Nature de l'organisation (26/12/2026, « un compte = une entreprise »). Même liste que le serveur (NATURES).
export const NATURES: Option[] = [
  { value: "entreprise", label: "Entreprise", hint: "Société ou entreprise individuelle immatriculée" },
  { value: "independant", label: "Indépendant", hint: "Consultant ou expert qui travaille à son nom" },
  { value: "ong", label: "ONG ou association", hint: "Organisation à but non lucratif" },
  { value: "public", label: "Organisme public", hint: "Ministère, agence, établissement public, projet de l'État" },
  { value: "groupement", label: "Groupement", hint: "Plusieurs entreprises associées pour un marché" },
];

// Formes juridiques proposées à une entreprise (l'association est devenue une nature à part entière).
export const ENTREPRISE_FORMS: Option[] = ORG_TYPES.filter((o) => o.value !== "association");

// Effectif en tranches (26/12/2026, décision de Kevin).
export const COMPANY_SIZES: Option[] = [
  { value: "1", label: "1 personne" },
  { value: "2-10", label: "2 à 10" },
  { value: "11-50", label: "11 à 50" },
  { value: "51-200", label: "51 à 200" },
  { value: "200+", label: "Plus de 200" },
];
// Anciennes tranches, encore possibles sur des fiches remplies avant le 26/12/2026.
export const LEGACY_COMPANY_SIZES: Option[] = [
  { value: "1-5", label: "1 à 5" },
  { value: "6-20", label: "6 à 20" },
  { value: "21-50", label: "21 à 50" },
];

// Réseaux sociaux proposés dans « Mon entreprise ».
export const SOCIAL_NETWORKS = [
  { key: "facebook", label: "Facebook", placeholder: "facebook.com/ton-entreprise" },
  { key: "linkedin", label: "LinkedIn", placeholder: "linkedin.com/company/ton-entreprise" },
  { key: "x", label: "X (Twitter)", placeholder: "x.com/ton-entreprise" },
  { key: "instagram", label: "Instagram", placeholder: "instagram.com/ton-entreprise" },
] as const;
