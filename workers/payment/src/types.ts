export interface Env {
  DB: D1Database;
  USER: Fetcher;
  NOTIFICATION: Fetcher;
  CHAPCHAPPAY_API_KEY: string;
  CHAPCHAPPAY_ENCRYPTION_PASSWORD: string;
  INTERNAL_SECRET: string;
  JWT_SECRET: string;
}

export interface AuthedUser {
  userId: string;
  companyId: string;
  plan: "free" | "pro" | "entreprise";
}

export type Plan = "pro" | "entreprise";

export interface InitiateRequest {
  plan: Plan;
}

export interface TransactionRow {
  id: string;
  user_id: string;
  company_id: string;
  plan: Plan;
  amount: number;
  currency: string;
  status: "pending" | "success" | "failed";
  provider_ref: string | null;
  created_at: string;
  updated_at: string;
}
