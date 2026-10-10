export interface Env {
  DB: D1Database;
  NOTIFICATION: Fetcher;
  MEDIA: R2Bucket; // bucket makony-media (photo de profil reprise de Google)
  JWT_SECRET: string;
  INTERNAL_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  FRONTEND_URL: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  // Ticket remis par /signup/verify-code une fois l'email vérifié (voir signup.ts).
  ticket?: string;
  companyName?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface UserRow {
  id: string;
  company_id: string;
  email: string;
  password_hash: string;
  email_verified: number;
  verification_code_hash: string | null;
  verification_code_expires_at: string | null;
  verification_code_attempts: number;
  plan: "free" | "pro" | "entreprise";
  is_admin: number;
}
