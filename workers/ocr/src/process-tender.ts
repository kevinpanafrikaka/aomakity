import type { EnrichmentRequeueMessage, Env, OcrQueueMessage } from "./types";
import { renderPdfPages } from "./render-pdf";
import { remoteRenderConfigured, renderPdfPagesRemote } from "./remote-render";
import { extractEmbeddedJpegs } from "./extract-images";
import { ocrImage } from "./ai-gateway-client";
import { ocrImageWithContainer, ocrPdfWithContainer } from "./container-client";

// 3 pages suffisent pour l'objet, l'acheteur, le lieu et la date limite (29/09/2026, réduit de 5 : moins
// de temps de navigateur et moins d'appels au modèle vision). Les avis ARMP observés font 1 à 3 pages — une limite plus haute protège contre un
// document exceptionnellement long qui ferait exploser le temps de traitement et le coût
// (chaque page = un rendu + un appel au modèle vision).
const MAX_PAGES = 3;

// Ordre des navigateurs : local (Makony) d'abord par défaut ; avec REMOTE_RENDER_FIRST=1, le quota d'Efficience Globale est
// utilisé en premier (choix de Kevin le 30/09/2026, le quota de Makony étant saturé par les rattrapages). Si le premier
// refuse (429, quota du jour), on essaie l'autre ; si les deux échouent, les deux erreurs sont relancées (index.ts s'en sert).
async function renderWithFallback(env: Env, pdfBytes: ArrayBuffer): Promise<Buffer[]> {
  const remote = remoteRenderConfigured(env);
  const remoteFirst = remote && env.REMOTE_RENDER_FIRST === "1";
  const attempts: Array<[string, () => Promise<Buffer[]>]> = [
    ["local", () => renderPdfPages(env, pdfBytes, MAX_PAGES)],
    ...(remote ? ([["renfort EF", () => renderPdfPagesRemote(env, pdfBytes, MAX_PAGES)]] as Array<[string, () => Promise<Buffer[]>]>) : []),
  ];
  if (remoteFirst) attempts.reverse();

  const errors: string[] = [];
  for (const [name, run] of attempts) {
    try {
      return await run();
    } catch (error) {
      errors.push(String(error));
      console.log(JSON.stringify({ level: "warn", worker: "ocr", message: `Navigateur ${name} refusé : ${error}` }));
    }
  }
  throw new Error(errors.join(" | "));
}

// Pages d'annonce déjà conservées en images (30/09/2026) : OCR direct, sans PDF ni navigateur. 6 pages au plus.
async function processImages(env: Env, message: OcrQueueMessage, keys: string[]): Promise<void> {
  const pageTexts: string[] = [];
  for (const key of keys.slice(0, 6)) {
    const object = await env.PDFS.get(key);
    if (!object) continue;
    const mime = key.endsWith(".png") ? "image/png" : key.endsWith(".jpg") ? "image/jpeg" : key.endsWith(".webp") ? "image/webp" : key.endsWith(".gif") ? "image/gif" : null;
    if (!mime) continue;
    const bytes = new Uint8Array(await object.arrayBuffer());
    const text = (await ocrImageWithContainer(env, bytes, key)) ?? (await ocrImage(env, bytes, mime));
    if (text.trim()) pageTexts.push(text.trim());
  }
  const { imageKeys: _keys, ...rest } = message;
  await env.ENRICHMENT_QUEUE.send({ ...rest, ocrText: pageTexts.join("\n\n") });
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
  //    de sa lecture, on retombe sur l'ancien chemin ci-dessous.
  const fast = await ocrPdfWithContainer(env, pdfBytes, MAX_PAGES, message.tenderId);
  if (fast) {
    const requeue: EnrichmentRequeueMessage = { ...message, ocrText: fast };
    await env.ENRICHMENT_QUEUE.send(requeue);
    return;
  }

  // 1) PDF scanné : on extrait les photos JPEG déjà présentes dans le fichier (aucun navigateur, aucune
  //    limite Browser Rendering). 2) Sinon (images CCITT/JBIG2, flux compressés d'un autre type, texte vectoriel...), on
  //    retombe sur le rendu par navigateur d'origine.
  const jpegs = await extractEmbeddedJpegs(pdfBytes, MAX_PAGES);
  const pages: Array<{ image: Uint8Array; mime: "image/png" | "image/jpeg" }> =
    jpegs.length > 0
      ? jpegs.map((image) => ({ image, mime: "image/jpeg" as const }))
      : (await renderWithFallback(env, pdfBytes)).map((image) => ({ image, mime: "image/png" as const }));

  const pageTexts: string[] = [];
  for (const page of pages) {
    const text = await ocrImage(env, page.image, page.mime);
    if (text.trim()) pageTexts.push(text.trim());
  }
  const ocrText = pageTexts.join("\n\n");

  const requeueMessage: EnrichmentRequeueMessage = { ...message, ocrText };
  await env.ENRICHMENT_QUEUE.send(requeueMessage);
}
