export interface Env {
  DB: D1Database;
  USER: Fetcher;
  NOTIFICATION: Fetcher;
  CHAPCHAPPAY_ENCRYPTION_PASSWORD: string;
  INTERNAL_SECRET: string;
  JWT_SECRET: string;
  FRONTEND_URL: string; // adresse du site, pour les pages de retour après paiement
  CHARIOW_API_KEY: string; // secret (wrangler secret put), clé sk_live_ avec checkout.write + sales.read
  CHARIOW_WEBHOOK_SECRET: string; // secret (wrangler secret put), « whsec_… » du Pulse
  // Identifiants publics des 4 packs d'AOM chez Chariow (aom-orders.ts). Vide = pack pas encore en vente.
  CHARIOW_PRODUCT_AOM_6?: string;
  CHARIOW_PRODUCT_AOM_15?: string;
  CHARIOW_PRODUCT_AOM_30?: string;
  CHARIOW_PRODUCT_AOM_100?: string;
  // 20 AOM offerts (aom-gift.ts) : début des versements et dernier jour de création du compte, AAAA-MM-JJ inclus, heure de Conakry (= UTC).
  AOM_GIFT_START?: string;
  AOM_GIFT_END?: string;
}

export interface AuthedUser {
  userId: string;
  companyId: string;
  plan: "free" | "pro" | "entreprise";
}

export type Plan = "pro" | "entreprise";
export type Period = "monthly" | "annual";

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
