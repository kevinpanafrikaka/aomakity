import type { EnrichmentQueueMessage, Env } from "./types";
import { extractPdfText, summarizeAndClassify } from "./ai-gateway-client";

// En dessous de ce seuil, le texte extrait du PDF est considéré comme non exploitable
// (PDF scanné/image sans couche texte — env.AI.toMarkdown ne fait pas d'OCR) plutôt que
// comme un AO légitimement très court.
const MIN_TEXT_LENGTH = 200;

export async function enrichTender(env: Env, message: EnrichmentQueueMessage): Promise<void> {
  // Si le worker ocr a déjà fait le travail (message rebondi depuis ocr-queue), on saute
  // l'extraction native — inutile de rappeler /extract-pdf sur un PDF déjà su scanné.
  const text = message.ocrText ?? (await extractPdfText(env, message.pdfKey));

  if (text.trim().length < MIN_TEXT_LENGTH) {
    if (message.ocrText !== undefined) {
      // Même l'OCR n'a rien trouvé d'exploitable (page blanche, mauvaise qualité de scan...)
      // — pas de boucle infinie vers ocr-queue, on abandonne ce tender.
      throw new Error("Texte OCR insuffisant — impossible de résumer ce tender.");
    }
    // Pas de texte natif exploitable — on bascule vers l'OCR.
    await env.OCR_QUEUE.send(message);
    return;
  }

  const { summary, region, sector } = await summarizeAndClassify(env, text);

  // sector est réécrit sans condition (contrairement à region) : la valeur brute posée par
  // le collecteur/parser n'est pas fiable comme secteur d'activité (voir le commentaire sur
  // SECTORS dans ai-gateway-client.ts) — la classification IA fait autorité une fois connue.
  await env.DB.prepare(
    `UPDATE tenders SET summary = ?, region = COALESCE(?, region), sector = ?, enriched = 1, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(summary, region, sector, message.tenderId)
    .run();

  await env.NOTIFICATION_QUEUE.send({ tenderId: message.tenderId });
}
