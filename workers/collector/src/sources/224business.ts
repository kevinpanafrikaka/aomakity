import { fetchPage } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// 224 Business ne propose pas d'API — scraping HTML du thème WordPress custom (vérifié
// le 24/09/2026). Chaque item de liste porte un data-id stable (post ID WordPress),
// utilisé comme itemId. La liste est triée du plus récent au plus ancien (vérifié sur les
// dates affichées) — on peut donc s'arrêter dès qu'un item déjà connu apparaît, comme ARMP.
// 10 items/page confirmé.
const BASE_URL = "https://224business.com/appels-offres";
const MAX_PAGES = 10; // 100 AO les plus récents au premier run (catalogue total ~714).
// Comme jaoguinee.ts (voir son commentaire) — chaque item coûte une requête de liste ET
// une requête de détail, ce qui dépasse la limite de 50 sous-requêtes/invocation (plan
// Free) sur un run avec beaucoup de nouveautés. Plafonné, le reste repris au cron suivant.
// Workers Paid (30/09/2026) : 10 000 sous-requêtes par invocation au lieu de 50 (chaque item en coûte environ 4) ; 100 par passage
// reste poli envers le site source et évite un pic d'appels IA si beaucoup de nouveautés arrivent d'un coup.
const MAX_NEW_ITEMS_PER_RUN = 100;

interface ListingItem {
  itemId: string;
  detailUrl: string;
}

function extractListingItems(html: string): ListingItem[] {
  const items: ListingItem[] = [];
  const blocks = html.split('<div class="job-card');
  for (let i = 1; i < blocks.length; i++) {
    const block = blocks[i] as string;
    const idMatch = /data-id="(\d+)"/.exec(block);
    const urlMatch = /<a href="(https:\/\/224business\.com\/appels-offres\/[^"]+)" class="card-body card-link"/.exec(block);
    if (idMatch && urlMatch) {
      items.push({ itemId: idMatch[1] as string, detailUrl: urlMatch[1] as string });
    }
  }
  return items;
}

function buildListingUrl(page: number): string {
  return page === 1 ? `${BASE_URL}/` : `${BASE_URL}/page/${page}/`;
}

export async function collect224Business(env: Env, source: Source): Promise<void> {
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
