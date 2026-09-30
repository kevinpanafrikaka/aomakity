import type { Env } from "./types";
import { ocrImage } from "./ai-gateway-client";
import { classifyNotice } from "./notice-type";

export interface NormalizedTenderBase {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  buyer: string | null;
  source: string;
  sourceUrl: string;
  // Rempli seulement quand la source fournit elle-même une localisation fiable (ex: champ
  // "localisation" d'O'boulot, voir parse/oboulot.ts) — sinon laissé à null, à déterminer
  // plus tard par l'IA (enrichment, COALESCE, ne l'écrase jamais si déjà posé ici).
  region: string | null;
  sector: string | null;
  marketType: string | null;
  publishedAt: string | null;
  // Date limite officielle si la source la fournit (AAAA-MM-JJ) ; sinon null, à extraire par l'IA (enrichment).
  deadlineAt?: string | null;
}

// Trois façons d'acquérir le document source selon la source : un PDF téléchargeable
// classique (ARMP, et certaines annonces 224 Business), une galerie d'images de page sans
// PDF réel, ou le texte intégral de l'avis déjà présent en clair dans le HTML — les trois
// cas coexistent sur 224 Business (voir parse/224business.ts).
export type TenderDocument =
  | { kind: "pdf"; pdfSourceUrl: string }
  | { kind: "images"; imageUrls: string[] }
  | { kind: "text"; text: string };

export interface NormalizedTender extends NormalizedTenderBase {
  document: TenderDocument;
}

async function hashBytes(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function insertTenderRow(
  env: Env,
  tender: NormalizedTenderBase,
  pdfUrl: string | null,
  pdfHash: string | null
): Promise<boolean> {
  // Attribution, PV, plan de passation, rectificatif : conservé mais masqué ('excluded') et jamais résumé par l'IA.
  const noticeType = classifyNotice(tender.title);
  const status = noticeType === "opportunity" ? "active" : "excluded";
  await env.DB.prepare(
    `INSERT INTO tenders
      (id, reference, title, description, buyer, source, source_url, region, sector, market_type, published_at, deadline_at, pdf_url, pdf_hash, status, notice_type)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      tender.id,
      tender.reference,
      tender.title,
      tender.description,
      tender.buyer,
      tender.source,
      tender.sourceUrl,
      tender.region,
      tender.sector,
      tender.marketType,
      tender.publishedAt,
      tender.deadlineAt ?? null,
      pdfUrl,
      pdfHash,
      status,
      noticeType
    )
    .run();

  await env.DB.prepare("UPDATE raw_pages SET status = 'processed' WHERE id = ?").bind(tender.id).run();
  return noticeType === "opportunity";
}

async function storeWithPdf(env: Env, tender: NormalizedTenderBase, pdfSourceUrl: string): Promise<void> {
  const pdfResponse = await fetch(pdfSourceUrl);
  if (!pdfResponse.ok) {
    throw new Error(`Échec de téléchargement du PDF : HTTP ${pdfResponse.status} pour ${pdfSourceUrl}`);
  }
  const pdfBytes = await pdfResponse.arrayBuffer();
  const pdfHash = await hashBytes(pdfBytes);
  const pdfKey = `pdfs/${tender.source}/${tender.id}.pdf`;
  await env.PDFS.put(pdfKey, pdfBytes, { httpMetadata: { contentType: "application/pdf" } });

  if (!(await insertTenderRow(env, tender, pdfKey, pdfHash))) return;

  // On ne sait pas encore distinguer un PDF scanné (image) d'un PDF texte natif sans
  // l'ouvrir — enrichment fait ce tri lui-même (bascule vers ocr-queue si le texte extrait
  // est vide/quasi-vide).
  await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey });
}

// Pas de PDF réel disponible (cas fréquent sur 224 Business) — les pages sont déjà des
// images individuelles, donc pas besoin du rendu PDF→image que fait le worker ocr : on
// OCRise directement ici via ai-gateway, et on envoie le texte déjà prêt à enrichment-queue.
async function storeWithImages(env: Env, tender: NormalizedTenderBase, imageUrls: string[]): Promise<void> {
  const texts: string[] = [];
  for (const imageUrl of imageUrls) {
    const imageResponse = await fetch(imageUrl);
    if (!imageResponse.ok) continue; // une page manquante ne doit pas faire échouer tout le document
    const imageBytes = await imageResponse.arrayBuffer();
    const text = await ocrImage(env, imageBytes);
    if (text.trim()) texts.push(text.trim());
  }
  const ocrText = texts.join("\n\n");

  if (!(await insertTenderRow(env, tender, null, null))) return;

  // pdfKey n'a pas de sens ici (pas de PDF) — ignoré par enrichment dès que ocrText est
  // fourni (voir enrichment/src/enrich.ts), donc une chaîne vide suffit.
  await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText });
}

// Le texte intégral de l'avis est déjà en clair dans le HTML — pas besoin d'OCR, on
// l'envoie tel quel à enrichment-queue, comme pour storeWithImages.
async function storeWithText(env: Env, tender: NormalizedTenderBase, text: string): Promise<void> {
  if (!(await insertTenderRow(env, tender, null, null))) return;
  await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText: text });
}

// id/reference suivent la convention `${sourceId}_${itemId}` déjà utilisée par collector
// pour raw_pages.id (voir collector/src/enqueue.ts) — on réutilise la même valeur ici
// pour pouvoir marquer la ligne raw_pages correspondante comme traitée.
export async function storeTender(env: Env, tender: NormalizedTender): Promise<void> {
  const existing = await env.DB.prepare("SELECT id FROM tenders WHERE id = ?").bind(tender.id).first();
  if (existing) return; // déjà traité (retry de queue ou re-collecte) — rien à refaire

  if (tender.document.kind === "pdf") {
    await storeWithPdf(env, tender, tender.document.pdfSourceUrl);
  } else if (tender.document.kind === "images") {
    await storeWithImages(env, tender, tender.document.imageUrls);
  } else {
    await storeWithText(env, tender, tender.document.text);
  }
}
