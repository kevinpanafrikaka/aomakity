import type { EnrichmentRequeueMessage, Env, OcrQueueMessage } from "./types";
import { renderPdfPages } from "./render-pdf";
import { extractEmbeddedJpegs } from "./extract-images";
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

  // 1) PDF scanné : on extrait les photos JPEG déjà présentes dans le fichier (aucun navigateur, aucune
  //    limite Browser Rendering). 2) Sinon (images CCITT/JBIG2, flux compressés d'un autre type, texte vectoriel...), on
  //    retombe sur le rendu par navigateur d'origine.
  const jpegs = await extractEmbeddedJpegs(pdfBytes, MAX_PAGES);
  const pages: Array<{ image: Uint8Array; mime: "image/png" | "image/jpeg" }> =
    jpegs.length > 0
      ? jpegs.map((image) => ({ image, mime: "image/jpeg" as const }))
      : (await renderPdfPages(env, pdfBytes, MAX_PAGES)).map((image) => ({ image, mime: "image/png" as const }));

  const pageTexts: string[] = [];
  for (const page of pages) {
    const text = await ocrImage(env, page.image, page.mime);
    if (text.trim()) pageTexts.push(text.trim());
  }
  const ocrText = pageTexts.join("\n\n");

  const requeueMessage: EnrichmentRequeueMessage = { ...message, ocrText };
  await env.ENRICHMENT_QUEUE.send(requeueMessage);
}
