export interface Env {
  DB: D1Database;
  USER: Fetcher;
  NOTIFICATION: Fetcher;
  CHAPCHAPPAY_API_KEY: string;
  CHAPCHAPPAY_ENCRYPTION_PASSWORD: string;
  INTERNAL_SECRET: string;
  JWT_SECRET: string;
  FRONTEND_URL: string; // adresse du site, pour les pages de retour après paiement
  // Chariow (09/12/2026). PAYMENT_PROVIDER choisit le fournisseur des NOUVEAUX paiements : "chapchappay" (défaut)
  // ou "chariow". Les deux webhooks restent ouverts pour finir les paiements en cours lors de la bascule.
  PAYMENT_PROVIDER?: string;
  CHARIOW_API_KEY: string; // secret (wrangler secret put), clé sk_live_ avec checkout.write + sales.read
  CHARIOW_WEBHOOK_SECRET: string; // secret (wrangler secret put), « whsec_… » du Pulse
  CHARIOW_PRODUCT_PRO_MONTHLY?: string; // identifiants publics des 4 produits Chariow (pas secrets : wrangler.toml)
  CHARIOW_PRODUCT_PRO_ANNUAL?: string;
  CHARIOW_PRODUCT_ENTREPRISE_MONTHLY?: string;
  CHARIOW_PRODUCT_ENTREPRISE_ANNUAL?: string;
  // Offre de lancement (launch-trial.ts) : période d'inscription donnant droit au mois Entreprise offert, AAAA-MM-JJ
  // inclus, heure de Conakry (= UTC). Vides ou invalides = offre fermée.
  LAUNCH_TRIAL_START?: string;
  LAUNCH_TRIAL_END?: string;
  // Crédits de l'Espace émetteur (25/12/2026, credits.ts) : worker issuer (solde des organisations) et 6 produits Chariow
  // (packs de 1, 2 et 4 crédits au prix normal, et les mêmes à −50 % pendant la période de lancement ISSUER_LAUNCH_*).
  ISSUER: Fetcher;
  CHARIOW_PRODUCT_CREDITS_1?: string;
  CHARIOW_PRODUCT_CREDITS_2?: string;
  CHARIOW_PRODUCT_CREDITS_4?: string;
  CHARIOW_PRODUCT_CREDITS_LAUNCH_1?: string;
  CHARIOW_PRODUCT_CREDITS_LAUNCH_2?: string;
  CHARIOW_PRODUCT_CREDITS_LAUNCH_4?: string;
  // Code de réduction Chariow appliqué au seul pack « 1 crédit » (hors lancement), pour un paiement de test à petit prix
  // (25/12/2026). Secret posé dans le tableau de bord Cloudflare, à SUPPRIMER après le test. Si le code est épuisé ou
  // refusé, le paiement est rouvert sans réduction (credits.ts), donc un oubli ne bloque pas les achats.
  CHARIOW_TEST_DISCOUNT_CODE?: string;
  ISSUER_LAUNCH_START?: string;
  ISSUER_LAUNCH_END?: string;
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
  phone?: string; // Chariow : numéro à utiliser si le profil n'en a pas (mobile guinéen)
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
