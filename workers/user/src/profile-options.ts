// Listes fixes du formulaire de profil — dupliquées de tenders/src/taxonomy.ts et
// enrichment/src/ai-gateway-client.ts (mêmes valeurs), comme les autres petites constantes partagées
// entre workers dans ce projet. Voir docs/formulaire-profil.md.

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

export const MARKET_TYPES = ["Fournitures", "Travaux", "Services", "Consultance"];

// Élargies le 14/10/2026 (décision de Kevin) : les anciennes valeurs restent valides (comptes existants).
export const JOB_ROLES = ["dirigeant", "commercial", "marches_publics", "consultant", "administratif", "ong_institution", "etudiant", "autre"];
export const USAGE_MODES = ["entreprise", "independant", "ong_cabinet", "achat", "veille"];
export const REFERRAL_SOURCES = ["reseaux_sociaux", "bouche_a_oreille", "recherche", "autre"];

// « Statut » = forme juridique OHADA (13/10/2026, liste validée par Kevin, complétée par les formes réellement
// présentes dans l'annuaire Telemo : succursale, SA unipersonnelle, entreprenant) + association/ONG.
export const ORG_TYPES = [
  "sarlu",
  "sarl",
  "individuelle",
  "entreprenant",
  "sa",
  "sau",
  "sas",
  "sasu",
  "snc",
  "scs",
  "gie",
  "succursale",
  "association",
  "autre",
];
// Nature de l'organisation (26/12/2026, décision de Kevin : « un compte = une entreprise »). La forme juridique
// OHADA (ORG_TYPES) n'est demandée que pour « entreprise » : une ONG, un organisme public ou un groupement n'en ont pas.
export const NATURES = ["entreprise", "independant", "ong", "public", "groupement"];

// Effectif en tranches (26/12/2026, décision de Kevin). Les anciennes tranches restent acceptées pour les fiches
// déjà remplies (affichées telles quelles jusqu'au prochain choix).
export const COMPANY_SIZES = ["1", "2-10", "11-50", "51-200", "200+"];
export const LEGACY_COMPANY_SIZES = ["1-5", "6-20", "21-50"];

// « Ville » = préfecture (stable, non touchée par la réforme communale de 2024) ; Conakry, qui est une seule
// préfecture, est détaillé par communes (liste arrêtée par Kevin le 29/09/2026).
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
