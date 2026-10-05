import type { OcrContainer } from "./container";

export interface Env {
  OCR_CONTAINER: DurableObjectNamespace<OcrContainer>; // conteneur Tesseract (30/09/2026)
  CONTAINER_OCR?: string; // "1" = essayer d'abord le conteneur Tesseract ; repli sur l'ancien chemin (JPEG / navigateur / DeepSeek)
  BROWSER: Fetcher; // Browser Rendering binding
  PDFS: R2Bucket;
  AI_GATEWAY: Fetcher; // Service Binding vers ai-gateway
  ENRICHMENT_QUEUE: Queue<EnrichmentRequeueMessage>;
  REMOTE_RENDER_URL?: string; // renfort navigateur (ocr-render-ef, compte Efficience Globale)
  REMOTE_RENDER_SECRET?: string;
  REMOTE_RENDER_FIRST?: string; // "1" = essayer le renfort Efficience Globale avant le navigateur local
  INTERNAL_SECRET: string; // même valeur que le secret INTERNAL_SECRET d'ai-gateway
}

// Doit rester identique à extractor/src/store.ts — c'est le contrat du message posté
// sur ocr-queue par enrichment (bascule quand ai-gateway /extract-pdf ne trouve pas de
// texte natif exploitable).
export interface OcrQueueMessage {
  tenderId: string;
  pdfKey: string;
  // Annonce publiée en images (224 Business) : clés des pages dans makony-pdfs, lues directement (pas de PDF ni de navigateur).
  imageKeys?: string[];
  // Date limite corrompue dans le texte natif (05/10/2026, voir enrichment/src/deadline-regex.ts
  // looksLikeGarbledDeadline) : on saute le conteneur Tesseract (étape 0, qui garderait le même texte natif pour
  // une page qui "a déjà du texte") et on relit directement par l'image (vision), seule façon de dépasser un
  // encodage corrompu dans le flux de texte du PDF.
  forceVisionOcr?: boolean;
}

// Message renvoyé vers enrichment-queue une fois l'OCR terminé — enrichment (déjà codé)
// doit être ajusté pour utiliser ocrText directement au lieu de rappeler /extract-pdf.
export interface EnrichmentRequeueMessage extends OcrQueueMessage {
  ocrText: string;
}
