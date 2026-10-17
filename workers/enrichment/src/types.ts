export interface Env {
  DB: D1Database;
  AI_GATEWAY: Fetcher; // Service Binding vers ai-gateway
  OCR: Fetcher; // Service Binding vers ocr (POST /plan-rows : lecture des plans de passation par le conteneur)
  OCR_QUEUE: Queue<EnrichmentQueueMessage>;
  NOTICE_SELF: Queue<EnrichmentQueueMessage>; // enrichment-queue elle-même, pour traiter à part un avis reconnu à la lecture
  NOTIFICATION_QUEUE: Queue<NotificationQueueMessage>;
  INTERNAL_SECRET: string; // même valeur que le secret INTERNAL_SECRET d'ai-gateway
}

// Doit rester identique à extractor/src/store.ts — c'est le contrat du message posté sur
// enrichment-queue par extractor (repris tel quel si on bascule vers ocr-queue). Le worker
// ocr renvoie ensuite le même message vers enrichment-queue avec ocrText rempli — doit
// rester identique à EnrichmentRequeueMessage dans ocr/src/types.ts.
export interface EnrichmentQueueMessage {
  tenderId: string;
  pdfKey: string;
  ocrText?: string;
  // Rattrapage : classe seulement procurement_type à partir du titre et du résumé déjà en base, sans toucher
  // au reste et sans notification. Posé à la main sur la file (voir enrich.ts).
  classifyOnly?: boolean;
  // Rattrapage : extrait seulement la date limite (deadline_at) à partir du texte déjà en base (+ PDF si le texte est court).
  deadlineOnly?: boolean;
  // Avis écarté (attribution, plan de passation, rectificatif) : en tirer des données structurées (voir notice.ts).
  noticeOnly?: boolean;
  // Rejeu à partir du texte déjà lu (colonne source_text), sans relire le PDF ni les images.
  retext?: boolean;
  // Écrit seulement le titre lisible (display_title) à partir du titre, du résumé et de l'acheteur déjà en base.
  titleOnly?: boolean;
  // Calcule seulement le vecteur « AO similaires » (voir embed.ts).
  embedOnly?: boolean;
  // Écrit seulement le résumé détaillé (accroche + rubriques) à partir de source_text (voir details.ts).
  detailsOnly?: boolean;
  // Avec detailsOnly : refonte d'un résumé existant (garde le texte accrocheur déjà là, n'en crée pas) — voir details.ts.
  detailsRefresh?: boolean;
  // Écrit seulement le texte accrocheur (`contexte` de summary_details) d'un AO déjà résumé (voir details.ts).
  contexteOnly?: boolean;
  // Traduit en français le projet IATI dont l'identifiant (aid) est donné (voir translate-project.ts) ; tenderId reçoit le même aid.
  translateProject?: string;
  // Date limite corrompue dans le texte natif (05/10/2026, voir looksLikeGarbledDeadline) : ocr-queue doit relire la
  // page par l'image (vision), pas par le conteneur Tesseract (qui garderait le même texte natif corrompu pour une
  // page qui a "déjà du texte"). Posé par enrich.ts, lu par ocr/src/process-tender.ts.
  forceVisionOcr?: boolean;
}

export interface NotificationQueueMessage {
  tenderId: string;
}
