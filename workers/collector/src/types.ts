export interface Env {
  DB: D1Database;
  RAW: R2Bucket;
  PARSER_QUEUE: Queue<ParserQueueMessage>;
  ENRICHMENT_QUEUE: Queue<{ tenderId: string; pdfKey: string; translateProject: string }>; // traduction des projets IATI
  MYBROWSER?: Fetcher;
  WEBSCRAPING_AI_KEY?: string;
  IATI_DATASTORE_KEY?: string; // transactions datées (engagements/décaissements), 08/10/2026
}

export interface Source {
  id: string;
  name: string;
  url: string;
  type: string | null;
  config: string | null;
  cron: string | null;
  active: number; // D1 stores BOOLEAN as 0/1
  last_success_at: string | null;
  last_error_at: string | null;
  created_at: string;
}

export interface ParserQueueMessage {
  sourceId: string;
  sourceName: string;
  url: string;
  r2Key: string;
}
