import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";

// 224 Business n'a pas d'API — collector stocke le HTML brut de la page de détail (voir
// collector/src/sources/224business.ts). Trois cas de document possibles, découverts en
// traitant un vrai lot de 44 annonces le 24/09/2026 : un vrai PDF téléchargeable (rare),
// une galerie d'images de page (WordPress convertit certains PDF en JPG pour l'aperçu,
// sans exposer le fichier original), ou le texte intégral de l'avis déjà en clair dans le
// HTML (pas de document joint du tout) — voir store.ts pour le traitement des trois cas.

function extractRecapValue(html: string, key: string): string | null {
  const regex = new RegExp(`<span class="recap-key">${key}</span>\\s*<span class="recap-val">\\s*(?:<a[^>]*>)?\\s*([^<]+)`, "i");
  const match = regex.exec(html);
  return match ? decodeHtmlEntities((match[1] as string).trim()) : null;
}

function extractTitle(html: string): string {
  const match = /<h1 class="single-title">([\s\S]*?)<\/h1>/.exec(html);
  return match ? decodeHtmlEntities((match[1] as string).trim()) : "Sans titre";
}

// Se limite au bloc de contenu principal pour ne pas confondre le document de l'AO avec
// d'autres PDF/images ailleurs sur la page (logo, sidebar, annonces liées...).
function extractSingleContent(html: string): string {
  const start = html.indexOf('class="single-content"');
  if (start === -1) return html;
  const end = html.indexOf("<!-- /single-main -->", start);
  return end === -1 ? html.slice(start) : html.slice(start, end);
}

function findRealPdfUrl(contentHtml: string): string | null {
  const match = /href="(https:\/\/224business\.com\/wp-content\/uploads\/[^"]+\.pdf)"/i.exec(contentHtml);
  return match ? (match[1] as string) : null;
}

// Plusieurs variantes de suffixe observées sur un échantillon de 44 annonces réelles :
// _page-0001-scaled.jpg, _page-0001-1-scaled.jpg (réupload), _page-0001.jpg (sans
// -scaled) — on ne fixe donc que "_page-<chiffres>" comme ancre fiable, le reste est libre.
function findPageImages(contentHtml: string): string[] {
  return [...contentHtml.matchAll(/src="(https:\/\/224business\.com\/wp-content\/uploads\/[^"]+_page-\d+[^"]*\.jpg)"/gi)].map(
    (m) => m[1] as string
  );
}

// "Publié le" est affiché au format DD/MM/YYYY — converti en YYYY-MM-DD car
// tenders/src/list.ts trie published_at comme une chaîne (ORDER BY ... DESC), donc le
// format doit rester lexicographiquement croissant avec le temps.
// Dernier recours quand ni PDF ni images de page ne sont trouvés — le texte de l'avis est
// écrit directement dans le HTML (balises <p>/<ul>/<li>...), il suffit de les retirer.
function extractPlainText(contentHtml: string): string {
  return decodeHtmlEntities(contentHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

function frDateToIso(label: string | null): string | null {
  const match = label ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(label) : null;
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
}

// Le r2Key suit le format raw/{sourceId}/{itemId}.html (voir collector/src/enqueue.ts,
// enqueueRawItem) — on en retire l'itemId plutôt que de le faire transiter par le message,
// pour rester compatible avec le contrat ParserQueueMessage partagé avec collector.
function itemIdFromR2Key(r2Key: string, sourceId: string): string {
  return r2Key.slice(`raw/${sourceId}/`.length).replace(/\.[^.]+$/, "");
}

export async function parse224Business(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) {
    throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  }
  const html = await object.text();

  const id = `${message.sourceId}_${itemIdFromR2Key(message.r2Key, message.sourceId)}`;
  const contentHtml = extractSingleContent(html);
  const realPdfUrl = findRealPdfUrl(contentHtml);
  const pageImages = findPageImages(contentHtml);

  const base = {
    id,
    reference: id,
    title: extractTitle(html),
    description: null,
    buyer: extractRecapValue(html, "Organisme"),
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: extractRecapValue(html, "Secteur"),
    marketType: "appel_offres",
    publishedAt: frDateToIso(extractRecapValue(html, "Publié le")),
  };

  if (realPdfUrl) {
    await storeTender(env, { ...base, document: { kind: "pdf", pdfSourceUrl: realPdfUrl } });
  } else if (pageImages.length > 0) {
    await storeTender(env, { ...base, document: { kind: "images", imageUrls: pageImages } });
  } else {
    const text = extractPlainText(contentHtml);
    if (text.length < 100) {
      throw new Error(`Aucun contenu exploitable (ni PDF, ni images, ni texte) pour ${message.url}`);
    }
    await storeTender(env, { ...base, document: { kind: "text", text } });
  }
}
