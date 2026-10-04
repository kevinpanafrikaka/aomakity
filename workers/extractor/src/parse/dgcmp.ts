import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";

// Miroir du format stocké dans R2 par collector/src/sources/dgcmp.ts — un post WordPress
// brut récupéré via l'API REST native (/wp-json/wp/v2/posts).
export interface DgcmpPost {
  id: number;
  date: string;
  link: string;
  slug: string;
  title: { rendered: string };
  content: { rendered: string };
  categories: number[];
}

// Catégorie -> type de marché Makony, vérifiées le 25/09/2026 via /wp-json/wp/v2/categories.
// Un post peut appartenir à plusieurs catégories (rare) : priorité au type le plus
// spécifique (international > restreint > manifestation d'intérêt > ouvert générique).
const MARKET_TYPE_BY_CATEGORY: Record<number, string> = {
  128: "appel_offres_international", // Appels d'Offres Internationale
  127: "appel_offres_restreint", // Appels d'Offres Restreint
  126: "manifestation_interet", // Appel à Manifestation d'Intérêt
  1: "appel_offres", // Avis d'Appel d'Offres Ouvert
  83: "appel_offres", // Appels d'Offres
};
const CATEGORY_PRIORITY = [128, 127, 126, 1, 83];

// Catégories DGCMP des avis d'ATTRIBUTION (page /attribution-des-marches/). Numéro à relever dans
// https://dgcmp.gov.gn/wp-json/wp/v2/categories?per_page=100 (ouvert depuis un navigateur normal), puis à ajouter ici ET dans
// CATEGORY_IDS de collector/src/sources/dgcmp.ts (sinon le collecteur ne les demande pas). Tant que la liste est vide, seul le titre décide
// (classifyNotice : « attribution », « résultat », « procès-verbal »…).
const ATTRIBUTION_CATEGORY_IDS: number[] = [119]; // « Attribution des Marches » (60 articles au 03/10/2026)
// 121 = « Plan de Passation des Marches Public » (41 articles, sous-catégorie de 83) : rangé en « plan » (marchés prévus), pas en opportunité.
const PLAN_CATEGORY_IDS: number[] = [121];

function marketTypeFromCategories(categories: number[]): string {
  for (const catId of CATEGORY_PRIORITY) {
    if (categories.includes(catId)) return MARKET_TYPE_BY_CATEGORY[catId] as string;
  }
  return "appel_offres";
}

// Même schéma de contenu que 224 Business (vérifié le 25/09/2026 sur un vrai post DGCMP) :
// un vrai PDF téléchargeable est presque toujours présent en bas du contenu, avec en plus
// un aperçu en galerie d'images de page au-dessus (contrairement à 224 Business où c'est
// l'un ou l'autre). On priorise donc le PDF, bien plus fiable pour l'OCR/l'extraction.
function findRealPdfUrl(contentHtml: string): string | null {
  const match = /href="(https?:\/\/dgcmp\.gov\.gn\/wp-content\/uploads\/[^"]+\.pdf)"/i.exec(contentHtml);
  return match ? (match[1] as string).replace(/^http:\/\//, "https://") : null;
}

// Chaque <img> WordPress porte un srcset avec plusieurs résolutions ("url NNNw, ...") —
// le src par défaut est une miniature basse résolution (ex: 353x500), inutilisable pour
// l'OCR. On prend la variante la plus large du srcset (l'originale pleine résolution).
function extractPageImages(contentHtml: string): string[] {
  const images: string[] = [];
  for (const imgMatch of contentHtml.matchAll(/<img\b[^>]*>/gi)) {
    const tag = imgMatch[0];
    const srcsetMatch = /srcset="([^"]+)"/.exec(tag);
    let best: { url: string; width: number } | null = null;
    if (srcsetMatch) {
      for (const candidate of (srcsetMatch[1] as string).split(",")) {
        const parts = /^\s*(\S+)\s+(\d+)w\s*$/.exec(candidate);
        if (parts && (!best || Number(parts[2]) > best.width)) {
          best = { url: parts[1] as string, width: Number(parts[2]) };
        }
      }
    }
    if (best) {
      images.push(best.url.replace(/^http:\/\//, "https://"));
      continue;
    }
    const srcMatch = /\ssrc="([^"]+)"/.exec(tag);
    if (srcMatch) images.push((srcMatch[1] as string).replace(/^http:\/\//, "https://"));
  }
  return images;
}

export function extractPlainText(contentHtml: string): string {
  return decodeHtmlEntities(contentHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

// Factorisé pour être réutilisé par la route de relais (04/10/2026, _relay/dgcmp) : même
// lecture du post WordPress, que la source soit un message parser-queue classique ou un
// envoi direct depuis l'appareil de Kevin.
export function normalizeDgcmpPost(sourceId: string, post: DgcmpPost) {
  const id = `${sourceId}_${post.id}`;
  const contentHtml = post.content.rendered;
  const realPdfUrl = findRealPdfUrl(contentHtml);
  const pageImages = extractPageImages(contentHtml);
  const isAttributionPost = post.categories.some((categoryId) => ATTRIBUTION_CATEGORY_IDS.includes(categoryId));
  const isPlanPost = !isAttributionPost && post.categories.some((categoryId) => PLAN_CATEGORY_IDS.includes(categoryId));

  const base = {
    id,
    reference: id,
    title: decodeHtmlEntities(post.title.rendered),
    description: null,
    buyer: null, // pas de champ organisme distinct exposé par l'API WordPress de DGCMP
    source: sourceId,
    sourceUrl: post.link,
    region: null,
    sector: null, // les catégories DGCMP décrivent le type d'avis, pas un secteur métier
    marketType: isAttributionPost ? "attribution" : marketTypeFromCategories(post.categories),
    // Un avis d'attribution est enregistré mais écarté du fil (status « excluded ») et envoyé à la lecture des résultats : gagnant, montant,
    // fiche entreprise, AOM Awards. Sans catégorie connue, `noticeType` reste vide et le titre décide.
    ...(isAttributionPost ? { noticeType: "attribution" as const } : isPlanPost ? { noticeType: "plan" as const } : {}),
    publishedAt: post.date.slice(0, 10),
  };

  return { base, contentHtml, realPdfUrl, pageImages };
}

export async function parseDgcmp(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) {
    throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  }
  const post = await object.json<DgcmpPost>();
  const { base, contentHtml, realPdfUrl, pageImages } = normalizeDgcmpPost(message.sourceId, post);

  if (realPdfUrl) {
    await storeTender(env, { ...base, document: { kind: "pdf", pdfSourceUrl: realPdfUrl } });
  } else if (pageImages.length > 0) {
    await storeTender(env, { ...base, document: { kind: "images", imageUrls: pageImages } });
  } else {
    const text = extractPlainText(contentHtml);
    if (text.length < 100) {
      throw new Error(`Aucun contenu exploitable (ni PDF, ni images, ni texte) pour ${post.link}`);
    }
    await storeTender(env, { ...base, document: { kind: "text", text } });
  }
}
