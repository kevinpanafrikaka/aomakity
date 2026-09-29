export interface Env {
  DB: D1Database;
  USER: Fetcher;
  NOTIFICATION: Fetcher;
  CHAPCHAPPAY_API_KEY: string;
  CHAPCHAPPAY_ENCRYPTION_PASSWORD: string;
  INTERNAL_SECRET: string;
  JWT_SECRET: string;
  FRONTEND_URL: string; // adresse du site, pour les pages de retour après paiement
}

export interface AuthedUser {
  userId: string;
  companyId: string;
  plan: "free" | "pro" | "entreprise";
}

export type Plan = "pro" | "entreprise";
export type Period = "monthly" | "annual";

export interface InitiateRequest {
  plan: Plan;
  period?: Period; // « monthly » par défaut
}

export interface TransactionRow {
  id: string;
  user_id: string;
  company_id: string;
  plan: Plan;
  period: Period;
  amount: number;
  currency: string;
  status: "pending" | "success" | "failed";
  provider_ref: string | null;
  created_at: string;
  updated_at: string;
}
