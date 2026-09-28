export interface Env {
  AUTH: Fetcher;
  USER: Fetcher;
  TENDERS: Fetcher;
  PAYMENT: Fetcher;
  MONITORING: Fetcher;
  COLLECTOR: Fetcher;
  ADMIN_SECRET: string;
  ALLOWED_ORIGINS: string;
}
