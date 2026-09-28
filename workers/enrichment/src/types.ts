export interface Env {
  DB: D1Database;
  AI_GATEWAY: Fetcher; // Service Binding vers ai-gateway
  OCR_QUEUE: Queue<EnrichmentQueueMessage>;
  NOTIFICATION_QUEUE: Queue<NotificationQueueMessage>;
  INTERNAL_SECRET: string; // même valeur que le secret INTERNAL_SECRET d'ai-gateway
  DEBUG_SECRET?: string; // TEMPORAIRE — route /_debug_retry (debug-retry.ts)
}

// Doit rester identique à extractor/src/store.ts — c'est le contrat du message posté sur
// enrichment-queue par extractor (repris tel quel si on bascule vers ocr-queue). Le worker
// ocr renvoie ensuite le même message vers enrichment-queue avec ocrText rempli — doit
// rester identique à EnrichmentRequeueMessage dans ocr/src/types.ts.
export interface EnrichmentQueueMessage {
  tenderId: string;
  pdfKey: string;
  ocrText?: string;
}

export interface NotificationQueueMessage {
  tenderId: string;
}
