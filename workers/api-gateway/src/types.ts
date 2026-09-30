export interface Env {
  AUTH: Fetcher;
  USER: Fetcher;
  TENDERS: Fetcher;
  PAYMENT: Fetcher;
  MONITORING: Fetcher;
  NOTIFICATION: Fetcher; // désabonnement depuis un email (route publique protégée par un jeton signé)
  COLLECTOR: Fetcher;
  ADMIN_SECRET: string;
  ALLOWED_ORIGINS: string;
}
