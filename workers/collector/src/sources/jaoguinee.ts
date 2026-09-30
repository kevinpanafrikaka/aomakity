import { fetchPage } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// JAO Guinée ne propose pas d'API — scraping HTML WordPress classique (vérifié le
// 25/09/2026). Chaque item de liste a une URL au format /DD/MM/YYYY/slug/ID/ — l'ID
// numérique sert de clé de dédup. Liste triée du plus récent au plus ancien (vérifié sur
// les dates dans les URLs) — même arrêt anticipé qu'ARMP/224 Business.
const BASE_URL = "https://www.jaoguinee.com/category/appels-d-offres";
const MAX_PAGES = 10;
// Chaque nouvel item coûte une requête de liste ET une requête de détail (contrairement à
// ARMP, dont l'API JSON contient déjà tout) — sur le plan Workers Free (50 sous-requêtes
// par invocation), un premier rattrapage avec beaucoup de nouveautés dépasse vite cette
// limite (rencontré en le testant le 25/09/2026 : "Too many subrequests"). Plafond du
// nombre de nouveaux items par exécution — le reste sera repris aux prochains cycles du
// cron horaire, sans perte (la pagination reprend depuis le début à chaque run, mais
// l'arrêt anticipé sur isAlreadyCollected saute directement par-dessus ce qui est déjà fait).
// Workers Paid (30/09/2026) : 10 000 sous-requêtes par invocation au lieu de 50 (chaque item en coûte environ 4) ; 100 par passage
// reste poli envers le site source et évite un pic d'appels IA si beaucoup de nouveautés arrivent d'un coup.
const MAX_NEW_ITEMS_PER_RUN = 100;

interface ListingItem {
  itemId: string;
  detailUrl: string;
}

function extractListingItems(html: string): ListingItem[] {
  const items: ListingItem[] = [];
  const seen = new Set<string>();
  const regex = /https:\/\/www\.jaoguinee\.com\/\d{2}\/\d{2}\/\d{4}\/[a-z0-9-]+\/(\d+)\//g;
  for (const match of html.matchAll(regex)) {
    const detailUrl = match[0] as string;
    const itemId = match[1] as string;
    if (!seen.has(itemId)) {
      seen.add(itemId);
      items.push({ itemId, detailUrl });
    }
  }
  return items;
}

function buildListingUrl(page: number): string {
  return page === 1 ? `${BASE_URL}/` : `${BASE_URL}/page/${page}/`;
}

export async function collectJaoGuinee(env: Env, source: Source): Promise<void> {
  let newItemsCount = 0;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const listing = await fetchPage(buildListingUrl(page));
    const items = extractListingItems(listing.html);
    if (items.length === 0) return;

    for (const item of items) {
      if (await isAlreadyCollected(env, source.id, item.itemId)) {
        return; // trié du plus récent au plus ancien — le reste de la liste est déjà connu
      }
      if (newItemsCount >= MAX_NEW_ITEMS_PER_RUN) return; // le reste sera repris au prochain cron

      const detail = await fetchPage(item.detailUrl);
      await enqueueRawItem(
        env,
        source.id,
        source.name,
        item.itemId,
        "html",
        detail.html,
        "text/html; charset=utf-8",
        item.detailUrl
      );
      newItemsCount++;
    }
  }
}
