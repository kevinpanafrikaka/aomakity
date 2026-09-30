import { fetchPage } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// J360 (OctopusMind, Nantes) : agrégateur commercial d'appels d'offres. Ajouté sur décision de Kevin (30/09/2026), malgré l'avis contraire de Claude
// (les conditions de J360 interdisent aux abonnés la consultation automatisée et leur modèle est de vendre ces données). Garde-fous :
//  - page « Guinée » seulement (les avis en cours, ~175 le 30/09/2026), 3 pages de liste au plus par passage ;
//  - robots.txt respecté (nous ne sommes dans aucune règle nommée ; aucune règle n'interdit cette page) ;
//  - 25 fiches au plus par passage, 1,5 s entre deux requêtes, identification honnête (User-Agent AOMakity) ;
//  - seulement ce que la page montre sans compte (titre, lieu, date limite) : jamais l'acheteur ni les documents réservés aux abonnés ;
//  - chaque avis renvoie vers la fiche J360 d'origine.
// À retirer immédiatement (active = 0) si J360 le demande. Une offre d'API/licence de J360 serait la voie propre (voir docs).
const LIST_URL = "https://www.j360.info/appels-d-offres/afrique/guinee/";
const MAX_PAGES = 3;
const MAX_NEW_ITEMS_PER_RUN = 25;
const PAUSE_MS = 1500;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function extractItems(html: string): Array<{ itemId: string; detailUrl: string }> {
  const items = new Map<string, string>();
  for (const m of html.matchAll(/https:\/\/www\.j360\.info\/appels-d-offres\/(\d{6,9})-[A-Za-z0-9%_\-]+\/?/g)) {
    if (!items.has(m[1] as string)) items.set(m[1] as string, m[0]);
  }
  return [...items].map(([itemId, detailUrl]) => ({ itemId, detailUrl }));
}

export async function collectJ360(env: Env, source: Source): Promise<void> {
  let newItems = 0;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const listing = await fetchPage(page === 1 ? LIST_URL : `${LIST_URL}?page=${page}`);
    const items = extractItems(listing.html);
    if (items.length === 0) return;

    let newOnPage = 0;
    for (const item of items) {
      if (await isAlreadyCollected(env, source.id, item.itemId)) continue;
      if (newItems >= MAX_NEW_ITEMS_PER_RUN) return; // le reste est repris au passage suivant
      await sleep(PAUSE_MS);
      const detail = await fetchPage(item.detailUrl);
      await enqueueRawItem(env, source.id, source.name, item.itemId, "html", detail.html, "text/html; charset=utf-8", item.detailUrl);
      newItems++;
      newOnPage++;
    }
    if (newOnPage === 0) return; // page entièrement connue : inutile d'aller plus loin
    await sleep(PAUSE_MS);
  }
}
