export interface Env {
  AUTH: Fetcher;
  USER: Fetcher;
  TENDERS: Fetcher;
  PAYMENT: Fetcher;
  EXTRACTOR: Fetcher; // relais DGCMP (25/12/2026)
  MONITORING: Fetcher;
  NOTIFICATION: Fetcher; // désabonnement depuis un email (route publique protégée par un jeton signé)
  COLLECTOR: Fetcher;
  AI_GATEWAY: Fetcher;
  ISSUER: Fetcher; // Espace émetteur (24/12/2026)
  ALLOWED_ORIGINS: string;
}
