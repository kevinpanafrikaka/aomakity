export interface Env {
  DB: D1Database; // db-issuer
  TENDERS_DB: D1Database; // db-tenders
  FILES: R2Bucket; // aomakity-emetteurs (privé)
  PDFS: R2Bucket; // makony-pdfs (documents publics des AO)
  ENRICHMENT_QUEUE: Queue;
  USER: Fetcher;
  PAYMENT: Fetcher; // solde d'AOM du compte (/internal/aom/*)
  FRONTEND_URL: string;
  PUBLISH_OPEN: string; // "1" quand le dépôt des candidatures en ligne fonctionne (décision du 26/12/2026)
  NOTIFICATION: Fetcher; // cloche, appareil et email (/notify-user) : accusé de réception, ouverture des dossiers
  ISSUER_NOTIFY_SECRET?: string; // secret partagé avec notification ; absent = pas de notification (le reste marche)
}

// Fiche de l'entreprise candidate, telle que l'émetteur la lira après la date limite (sans RCCM ni NIF).
export interface CompanyCard {
  nature: string | null;
  orgType: string | null;
  sectors: string[];
  city: string | null;
  cityRegion: string | null;
  foundedYear: number | string | null;
  companySize: string | null;
  website: string | null;
  email: string | null;
  logoKey: string | null;
}

export interface Viewer {
  userId: string;
  isAdmin: boolean;
  companyVerified: boolean; // entreprise vérifiée par son domaine dans « Mon entreprise » (27/12/2026)
  companyId: string | null; // entreprise du compte (db-users), un dossier par entreprise et par AO (28/12/2026)
  companyName: string | null;
  companyCard: CompanyCard | null; // jointe au dossier de candidature
  plan: "free" | "pro" | "entreprise"; // forfait en cours, lu en base par user
}

export type OrgKind = "public" | "bailleur" | "ong" | "prive";
export type OrgStatus = "pending" | "approved" | "rejected" | "suspended";
export type TenderStatus = "draft" | "published" | "closed" | "cancelled";

export interface OrgRow {
  id: string;
  name: string;
  kind: OrgKind;
  buyer_id: string | null;
  email: string;
  phone: string | null;
  website: string | null;
  city: string | null;
  description: string | null;
  status: OrgStatus;
  review_note: string | null;
  created_by: string;
  created_at: string;
  reviewed_at: string | null;
  address: string | null;
  nif: string | null;
}

export interface RequiredDoc {
  label: string;
  required: boolean;
}

// Exigences de l'émetteur, en phrases (décision de Kevin, 30/12/2026, à la place des critères à points).
export type Priority = "prix" | "qualite" | "equilibre";

export interface Criteria {
  priority: Priority | null; // ce qui départage deux offres qui respectent les exigences
  items: { label: string; required: boolean }[]; // required : obligatoire ; sinon « un plus »
}

export interface IssuerTenderRow {
  id: string;
  org_id: string;
  created_by: string;
  title: string;
  reference: string | null;
  description: string;
  procurement_type: string | null;
  sector: string | null;
  region: string | null;
  deadline_at: string | null;
  submission: string | null;
  contact_email: string | null;
  doc_key: string | null;
  doc_name: string | null;
  doc_size: number | null;
  image_key: string | null;
  required_docs: string; // JSON RequiredDoc[]
  criteria: string; // JSON Criteria ("[]" tant que rien n'est saisi)
  status: TenderStatus;
  tender_id: string | null;
  published_at: string | null;
  credits_paid: number; // tranches de 15 jours déjà payées
  opened_notified_at: string | null; // émetteur prévenu de l'ouverture des dossiers (migration 097)
  created_at: string;
  updated_at: string;
}

export type ApplicationStatus = "draft" | "submitted" | "withdrawn";

export interface ApplicationRow {
  id: string;
  tender_id: string;
  user_id: string;
  company_id: string;
  company_name: string;
  company_info: string | null;
  status: ApplicationStatus;
  receipt_no: string | null;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationFileRow {
  application_id: string;
  doc_index: number;
  label: string;
  file_key: string;
  file_name: string;
  file_size: number;
  sha256: string;
  uploaded_at: string;
}
