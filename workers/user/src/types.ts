export interface Env {
  DB: D1Database;
  JWT_SECRET: string;
  INTERNAL_SECRET: string;
}

export interface SetPlanRequest {
  userId: string;
  plan: "free" | "pro" | "entreprise";
}

export interface AuthedUser {
  userId: string;
  companyId: string;
  plan: "free" | "pro" | "entreprise";
}

export interface UserProfileRow {
  id: string;
  email: string;
  whatsapp_number: string | null;
  plan: "free" | "pro" | "entreprise";
  email_verified: number;
  full_name: string | null;
  age: number | null;
  profession: string | null;
  referral_source: string | null;
}

export interface CompanyRow {
  id: string;
  name: string;
  sector: string | null;
  region: string | null;
}

export interface UpdateProfileRequest {
  whatsappNumber?: string | null;
  fullName?: string;
  age?: number;
  profession?: string;
  referralSource?: string;
}

export interface UpdateCompanyRequest {
  name?: string;
  sector?: string;
  region?: string;
}

export interface UpdateAlertsRequest {
  sectors: string[];
  regions: string[];
  // Heure UTC (0-23) du rapport quotidien groupé — Pro et Entreprise. Optionnel : ignoré
  // pour Free (aucun envoi réel).
  digestHour?: number;
}
