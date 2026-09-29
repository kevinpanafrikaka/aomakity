import type { EnrichmentRequeueMessage, Env, OcrQueueMessage } from "./types";
import { renderPdfPages } from "./render-pdf";
import { ocrImage } from "./ai-gateway-client";

// 3 pages suffisent pour l'objet, l'acheteur, le lieu et la date limite (29/09/2026, réduit de 5 : moins
// de temps de navigateur et moins d'appels au modèle vision). Les avis ARMP observés font 1 à 3 pages — une limite plus haute protège contre un
// document exceptionnellement long qui ferait exploser le temps de traitement et le coût
// (chaque page = un rendu + un appel au modèle vision).
const MAX_PAGES = 3;

export async function processTender(env: Env, message: OcrQueueMessage): Promise<void> {
  const pdfObject = await env.PDFS.get(message.pdfKey);
  if (!pdfObject) {
    throw new Error(`PDF introuvable dans R2 : ${message.pdfKey}`);
  }
  const pdfBytes = await pdfObject.arrayBuffer();

  const pageScreenshots = await renderPdfPages(env, pdfBytes, MAX_PAGES);

  const pageTexts: string[] = [];
  for (const screenshot of pageScreenshots) {
    const text = await ocrImage(env, screenshot);
    if (text.trim()) pageTexts.push(text.trim());
  }
  const ocrText = pageTexts.join("\n\n");

  const requeueMessage: EnrichmentRequeueMessage = { ...message, ocrText };
  await env.ENRICHMENT_QUEUE.send(requeueMessage);
}
