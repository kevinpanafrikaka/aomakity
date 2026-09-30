import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";

// JAO Guinée n'a pas d'API — collector stocke le HTML brut de la page de détail (voir
// collector/src/sources/jaoguinee.ts). Contrairement à 224 Business, un vrai PDF
// téléchargeable a été trouvé sur l'échantillon testé le 25/09/2026 — pipeline simple
// comme ARMP. Pas de logique OCR/images/texte ici tant qu'un contre-exemple réel n'a pas
// montré le besoin (voir l'historique 224 Business : mieux vaut découvrir les vrais cas
// en traitant un vrai lot que deviner à l'avance).

function extractTitle(html: string): string {
  const match = /<h1 class="elementor-heading-title[^"]*">([\s\S]*?)<\/h1>/.exec(html);
  return match ? decodeHtmlEntities((match[1] as string).trim()) : "Sans titre";
}

function findPdfUrl(html: string): string | null {
  const match = /href="(https:\/\/www\.jaoguinee\.com\/wp-content\/uploads\/[^"]+\.pdf)"/i.exec(html);
  return match ? (match[1] as string) : null;
}

// Le secteur vit dans la classe CSS du conteneur de l'article WordPress (ex:
// category-automobile-transport-appels-d-offres) — évite de maintenir une table de
// correspondance manuelle comme ARMP (21 sous-catégories côté JAO, contre 5 chez ARMP).
// BUG corrigé le 25/09/2026 : chercher ce motif dans le HTML entier attrapait le menu de
// navigation (identique sur toutes les pages, liste les 21 sous-catégories) plutôt que la
// vraie catégorie du post — tous les tenders ressortaient "Automobile Transport". Il faut
// isoler le conteneur data-elementor-type="single-post" (unique par page) avant de chercher.
function extractSector(html: string): string | null {
  const containerMatch = /data-elementor-type="single-post"[^>]*\bclass="([^"]+)"/.exec(html);
  if (!containerMatch) return null;
  const match = /category-([a-z0-9-]+?)-appels-d-offres/.exec(containerMatch[1] as string);
  if (!match) return null;
  return (match[1] as string)
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function extractPublishedAt(html: string): string | null {
  const match = /article:published_time" content="([^"]+)"/.exec(html);
  return match ? (match[1] as string) : null;
}

function itemIdFromR2Key(r2Key: string, sourceId: string): string {
  return r2Key.slice(`raw/${sourceId}/`.length).replace(/\.[^.]+$/, "");
}

// Annonce publiée en image ou en autre fichier (30/09/2026, règle de Kevin : une annonce en image est toujours récupérée) :
// lien de téléchargement vers une image du dossier wp-content/uploads quand il n'y a pas de PDF.
function findImageUrls(html: string): string[] {
  const urls = new Set<string>();
  for (const m of html.matchAll(/href="(https:\/\/www\.jaoguinee\.com\/wp-content\/uploads\/[^"]+\.(?:jpe?g|png|webp))"/gi)) urls.add(m[1] as string);
  return [...urls].slice(0, 8);
}

export async function parseJaoGuinee(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) {
    throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  }
  const html = await object.text();

  const id = `${message.sourceId}_${itemIdFromR2Key(message.r2Key, message.sourceId)}`;
  const pdfUrl = findPdfUrl(html);

  const imageUrls = pdfUrl ? [] : findImageUrls(html);
  if (!pdfUrl && imageUrls.length === 0) {
    throw new Error(`Aucun PDF ni image trouvé pour ${message.url}`);
  }

  await storeTender(env, {
    id,
    reference: id,
    title: extractTitle(html),
    description: null,
    buyer: null,
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: extractSector(html),
    marketType: "appel_offres",
    publishedAt: extractPublishedAt(html),
    document: pdfUrl ? { kind: "pdf", pdfSourceUrl: pdfUrl } : { kind: "images", imageUrls },
  });
}
