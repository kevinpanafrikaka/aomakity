export interface Env {
  DB: D1Database;
  PDFS: R2Bucket;
  IMAGES: ImagesBinding;
  JWT_SECRET: string;
  NOTIFICATION: Fetcher; // envoi du code de vérification d'une Page (voir page-claims.ts)
  PAGE_CLAIM_SECRET: string; // secret dédié partagé avec notification (route /send-page-claim-code)
  // « 1 » = les données collectées (attributaires, inscrits Telemo, attributions) redeviennent publiques. Par défaut masquées
  // (24/12/2026, décision de Kevin) : seules les Pages reprises par leur entreprise (managed_by = 'owner') sont publiques ;
  // le reste n'est lisible que par les routes /admin/*.
  COLLECTED_PUBLIC?: string;
}

export const collectedPublic = (env: Env) => env.COLLECTED_PUBLIC === "1";

export interface AuthedUser {
  userId: string;
  companyId: string;
  plan: "free" | "pro" | "entreprise";
}

export interface TenderRow {
  id: string;
  reference: string | null;
  title: string;
  description: string | null;
  summary: string | null;
  summary_details?: string | null; // JSON du résumé détaillé (voir enrichment/src/details.ts)
  buyer: string | null;
  source: string | null;
  source_url: string | null;
  country: string;
  region: string | null;
  sector: string | null;
  market_type: string | null;
  procurement_type: string | null;
  published_at: string | null;
  deadline_at: string | null;
  budget_amount: number | null;
  budget_currency: string;
  pdf_url: string | null;
  status: string;
  enriched: number;
  issuer_card?: string | null; // JSON propre aux AO publiés sur AOMakity (migration 098, écrit par issuer/src/publish.ts)
  created_at?: string | null; // arrivée dans AOMakity (UTC)
  also_sources?: string | null; // autres sources qui ont publié le même avis (doublons masqués), identifiants séparés par des virgules
}

export interface SearchParams {
  q: string | null;
  sector: string | null;
  region: string | null;
  marketType: string | null;
  procurementType: string | null;
  // Filtres multiples (« Pour toi ») : OU à l'intérieur d'une dimension, ET entre dimensions.
  sectors?: string[];
  regions?: string[];
  procurementTypes?: string[];
  // Profil de l'utilisateur : ne filtre pas, classe en premier ce qui correspond (tri « relevance », fusion Pour toi / Tous).
  prefSectors?: string[];
  prefRegions?: string[];
  prefProcurementTypes?: string[];
  newOnly?: boolean; // seulement les AO nouveaux pour l'utilisateur (sources suivies)
  newFirst?: boolean; // AO nouveaux d'abord
  userId?: string;
  tester?: boolean; // compte de l'essai complet : voit aussi les AO de test // rempli par listTenders, jamais par l'URL
  ids?: string[]; // identifiants précis (détail d'une notification)
  sources?: string[]; // slugs de sources (fiches publiques)
  buyers?: string[]; // slugs d'acheteurs (fiches publiques)
  sort?: "recent" | "deadline" | "popular" | "relevance";
  deadlineWithin?: number; // jours
  publishedWithin?: number; // jours (0 = aujourd'hui)
  includeClosed?: boolean; // inclure les AO dont la date limite est passée (masqués par défaut)
  page: number;
  pageSize: number;
}
