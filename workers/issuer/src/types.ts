export interface Env {
  DB: D1Database; // db-issuer
  TENDERS_DB: D1Database; // db-tenders
  FILES: R2Bucket; // aomakity-emetteurs (privé)
  PDFS: R2Bucket; // makony-pdfs (documents publics des AO)
  ENRICHMENT_QUEUE: Queue;
  USER: Fetcher;
  NOTIFICATION: Fetcher; // envoi du code de vérification de l'email professionnel
  FRONTEND_URL: string;
}

export interface Viewer {
  userId: string;
  isAdmin: boolean;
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
  credits: number;
  credits_expire_at: string | null;
  credits_reminded: string | null;
  address: string | null;
  nif: string | null;
  // Vérification (migration 094)
  verify_method: "email" | "document" | null;
  verify_submitted_at: string | null;
  verified_at: string | null;
  verify_email: string | null;
  verify_email_confirmed: number;
  verify_code_hash: string | null;
  verify_code_expires: string | null;
  verify_code_attempts: number;
  verify_codes_day: string | null;
  verify_codes_sent: number;
  verify_doc_key: string | null;
  verify_doc_type: string | null;
  verify_reg_number: string | null;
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
  status: TenderStatus;
  tender_id: string | null;
  published_at: string | null;
  credits_paid: number;
  created_at: string;
  updated_at: string;
}
