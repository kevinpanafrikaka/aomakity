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

export const JOB_ROLES = ["dirigeant", "commercial", "marches_publics", "consultant", "autre"];
export const USAGE_MODES = ["entreprise", "independant", "ong_cabinet", "veille"];
export const MARKET_SIZES = ["petits", "moyens", "grands", "tous"];
export const EXPERIENCES = ["aucune", "quelques", "regulier"];
export const REFERRAL_SOURCES = ["reseaux_sociaux", "bouche_a_oreille", "recherche", "autre"];

export const ORG_TYPES = ["societe", "ong", "cabinet", "cooperative", "individuelle", "autre"];
export const COMPANY_SIZES = ["1-5", "6-20", "21-50", "51-200", "200+"];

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
