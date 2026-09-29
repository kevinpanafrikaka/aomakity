import type { EnrichmentQueueMessage, Env } from "./types";
import { classifyProcurementType, extractPdfText, summarizeAndClassify } from "./ai-gateway-client";

// En dessous de ce seuil, le texte extrait du PDF est considéré comme non exploitable
// (PDF scanné/image sans couche texte — env.AI.toMarkdown ne fait pas d'OCR) plutôt que
// comme un AO légitimement très court.
const MIN_TEXT_LENGTH = 200;

export async function enrichTender(env: Env, message: EnrichmentQueueMessage): Promise<void> {
  if (message.classifyOnly) {
    // Rattrapage de procurement_type : ni PDF, ni OCR, ni notification (l'AO a déjà été enrichi).
    const row = await env.DB.prepare(`SELECT title, summary FROM tenders WHERE id = ?`)
      .bind(message.tenderId)
      .first<{ title: string; summary: string | null }>();
    if (!row) return;
    const procurementType = await classifyProcurementType(env, row.title, row.summary);
    if (procurementType) {
      await env.DB.prepare(`UPDATE tenders SET procurement_type = ? WHERE id = ?`).bind(procurementType, message.tenderId).run();
    }
    return;
  }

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

  const existing = await env.DB.prepare(`SELECT buyer FROM tenders WHERE id = ?`)
    .bind(message.tenderId)
    .first<{ buyer: string | null }>();

  const { summary, region, sector, procurementType, buyer } = await summarizeAndClassify(env, text, existing?.buyer ?? null);

  if (!summary.trim()) {
    // Réponse IA totalement vide (upstream a renvoyé "" — vu en pratique lors d'un pic de
    // retries le 28/09/2026, cause exacte non isolée) : ne jamais écrire ça en base, ça
    // écraserait un résumé/secteur déjà bons avec du vide. Mieux vaut laisser message.retry()
    // (catch de l'appelant, voir index.ts) retenter proprement.
    throw new Error("Réponse IA vide — nouvelle tentative nécessaire.");
  }

  // sector en COALESCE (comme region et buyer) : si le JSON n'a pas pu être parsé cette
  // fois-ci, parseResponse renvoie sector=null — sans ce COALESCE, un re-enrichissement raté
  // écrasait un secteur déjà correctement classé lors d'un passage précédent (trouvé le
  // 28/09/2026 sur src_jaoguinee_7584 pendant le backfill région). La classification IA reste
  // autoritaire quand elle réussit, seul l'échec est désormais protégé.
  await env.DB.prepare(
    `UPDATE tenders SET summary = ?, region = COALESCE(?, region), sector = COALESCE(?, sector), procurement_type = COALESCE(?, procurement_type), buyer = COALESCE(buyer, ?), enriched = 1, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(summary, region, sector, procurementType, buyer, message.tenderId)
    .run();

  await env.NOTIFICATION_QUEUE.send({ tenderId: message.tenderId });
}
