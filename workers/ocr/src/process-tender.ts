import type { EnrichmentRequeueMessage, Env, OcrQueueMessage } from "./types";
import { renderPdfPages } from "./render-pdf";
import { extractEmbeddedJpegs } from "./extract-images";
import { ocrImage } from "./ai-gateway-client";
import { MAX_PDF_PAGES, ocrImageWithContainer, ocrPdfWithContainer } from "./container-client";
import { focusText } from "./text-focus";

// Toutes les pages sont lues (01/10/2026). L'ancienne limite de 3 pages (29/09/2026) venait du plan Workers Free (10 min de navigateur par jour) et
// faisait manquer des dates limites écrites en fin de document (vu sur src_jaoguinee_7755 : date en page 9). Le conteneur Tesseract lit
// toutes les pages (MAX_PDF_PAGES, voir container-client.ts) ; les anciens chemins de secours (JPEG intégrés, navigateur + modèle de vision) coûtent
// un appel IA par page : ils lisent jusqu'à FALLBACK_PAGES pages, en commençant par les premières.
const FALLBACK_PAGES = 15;
// Une annonce en images compte rarement plus de quelques pages.
const MAX_IMAGE_PAGES = 20;
// Le message vers enrichment-queue est limité à 128 Ko : on envoie un texte réduit (début + fin + lignes de date limite), l'enrichment garde
// le reste de ce qu'il lit lui-même.
const MAX_QUEUE_TEXT = 60000;

// Navigateur local (Browser Rendering du compte AOMakity). Le renfort du compte Efficience Globale a été retiré le
// 25/12/2026 (décision de Kevin) : en cas de refus (429, quota du jour), l'erreur remonte et la file réessaie plus tard.
async function renderWithFallback(env: Env, pdfBytes: ArrayBuffer): Promise<Buffer[]> {
  try {
    return await renderPdfPages(env, pdfBytes, FALLBACK_PAGES);
  } catch (error) {
    console.log(JSON.stringify({ level: "warn", worker: "ocr", message: `Navigateur local refusé : ${error}` }));
    throw error;
  }
}

// Pages d'annonce déjà conservées en images (30/09/2026) : OCR direct, sans PDF ni navigateur. Jusqu'à MAX_IMAGE_PAGES pages.
async function processImages(env: Env, message: OcrQueueMessage, keys: string[]): Promise<void> {
  const pageTexts: string[] = [];
  for (const key of keys.slice(0, MAX_IMAGE_PAGES)) {
    const object = await env.PDFS.get(key);
    if (!object) continue;
    const mime = key.endsWith(".png") ? "image/png" : key.endsWith(".jpg") ? "image/jpeg" : key.endsWith(".webp") ? "image/webp" : key.endsWith(".gif") ? "image/gif" : null;
    if (!mime) continue;
    const bytes = new Uint8Array(await object.arrayBuffer());
    const text = (await ocrImageWithContainer(env, bytes, key)) ?? (await ocrImage(env, bytes, mime));
    if (text.trim()) pageTexts.push(text.trim());
  }
  const { imageKeys: _keys, ...rest } = message;
  await env.ENRICHMENT_QUEUE.send({ ...rest, ocrText: focusText(pageTexts.join("\n\n"), MAX_QUEUE_TEXT) });
}

export async function processTender(env: Env, message: OcrQueueMessage): Promise<void> {
  if (message.imageKeys && message.imageKeys.length > 0) return processImages(env, message, message.imageKeys);
  const pdfObject = await env.PDFS.get(message.pdfKey);
  if (!pdfObject) {
    throw new Error(`PDF introuvable dans R2 : ${message.pdfKey}`);
  }
  const pdfBytes = await pdfObject.arrayBuffer();

  // Certains « PDF » de l'ARMP sont en réalité des classeurs Excel (.xls) : ni Tesseract ni le navigateur ne peuvent les lire, et les
  // réessayer 20 fois ne sert à rien (vu le 30/09/2026 sur src_armp_30007, un plan de passation). On ignore le message sans erreur.
  if (!new TextDecoder("latin1").decode(new Uint8Array(pdfBytes, 0, Math.min(1024, pdfBytes.byteLength))).includes("%PDF-")) {
    console.log(JSON.stringify({ level: "warn", worker: "ocr", tenderId: message.tenderId, message: "Fichier qui n'est pas un PDF (classeur ou autre) : ignoré." }));
    return;
  }

  // 0) Conteneur Tesseract (30/09/2026) : lit aussi les scans à couches, sans navigateur ni IA. S'il est désactivé, en erreur ou peu sûr
  //    de sa lecture, on retombe sur l'ancien chemin ci-dessous. Sauté quand forceVisionOcr est posé (05/10/2026) : le conteneur
  //    garde le texte natif pour une page qui "a déjà du texte", exactement le texte corrompu qu'on cherche à dépasser.
  if (!message.forceVisionOcr) {
    const fast = await ocrPdfWithContainer(env, pdfBytes, MAX_PDF_PAGES, message.tenderId);
    if (fast) {
      const requeue: EnrichmentRequeueMessage = { ...message, ocrText: focusText(fast, MAX_QUEUE_TEXT) };
      await env.ENRICHMENT_QUEUE.send(requeue);
      return;
    }
  }

  // 1) PDF scanné : on extrait les photos JPEG déjà présentes dans le fichier (aucun navigateur, aucune
  //    limite Browser Rendering). 2) Sinon (images CCITT/JBIG2, flux compressés d'un autre type, texte vectoriel...), on
  //    retombe sur le rendu par navigateur d'origine.
  const jpegs = await extractEmbeddedJpegs(pdfBytes, FALLBACK_PAGES);
  const pages: Array<{ image: Uint8Array; mime: "image/png" | "image/jpeg" }> =
    jpegs.length > 0
      ? jpegs.map((image) => ({ image, mime: "image/jpeg" as const }))
      : (await renderWithFallback(env, pdfBytes)).map((image) => ({ image, mime: "image/png" as const }));

  const pageTexts: string[] = [];
  for (const page of pages) {
    const text = await ocrImage(env, page.image, page.mime);
    if (text.trim()) pageTexts.push(text.trim());
  }
  const ocrText = focusText(pageTexts.join("\n\n"), MAX_QUEUE_TEXT);

  const requeueMessage: EnrichmentRequeueMessage = { ...message, ocrText };
  await env.ENRICHMENT_QUEUE.send(requeueMessage);
}
