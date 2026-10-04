export interface Env {
  DB: D1Database;
  RAW: R2Bucket;
  PDFS: R2Bucket;
  OCR_QUEUE: Queue;
  ENRICHMENT_QUEUE: Queue;
  AI_GATEWAY: Fetcher;
  INTERNAL_SECRET: string;
  MYBROWSER?: Fetcher;
  WEBSCRAPING_AI_KEY?: string;
  SCRAPER_API_KEY?: string;
  SCRAPE_DO_TOKEN?: string;
}

// Doit rester identique à collector/src/types.ts — c'est le contrat du message posté
// sur parser-queue.
export interface ParserQueueMessage {
  sourceId: string;
  sourceName: string;
  url: string;
  r2Key: string;
}
