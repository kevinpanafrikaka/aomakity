import { fetchJson } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// Pub-Guinée (pubguinee.com), site WordPress guinéen de publication d'annonces. Ajouté le 01/10/2026 sur décision de Kevin.
// On lit l'API REST publique de WordPress (catégorie « Appels d'offre » = 3, ~2 à 3 avis par mois, 260 articles en tout) : une requête par passage en régime normal.
// Garde-fous : robots.txt respecté (tout autorisé sauf l'administration), 90 jours d'historique au premier passage (un avis plus ancien est
// de toute façon masqué par la règle des 90 jours), 40 avis au plus par passage, identification honnête (User-Agent AOMakity), chaque
// avis renvoie vers sa page d'origine. Le site republie des avis d'autres organismes : les doublons avec nos autres sources sont écartés
// à l'analyse (extractor/src/parse/pubguinee.ts).
const API = "https://pubguinee.com/wp-json/wp/v2/posts";
const CATEGORY_ID = 3;
const PER_PAGE = 20;
const MAX_PAGES = 3;
const MAX_NEW_ITEMS_PER_RUN = 40;
const HISTORY_DAYS = 90;

interface WpPost {
  id: number;
  date: string;
  title: { rendered: string };
  link: string;
  content: { rendered: string };
}

export async function collectPubGuinee(env: Env, source: Source): Promise<void> {
  const oldest = Date.now() - HISTORY_DAYS * 86_400_000;
  let newItems = 0;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const posts = await fetchJson<WpPost[]>(`${API}?categories=${CATEGORY_ID}&per_page=${PER_PAGE}&page=${page}&_fields=id,date,title,link,content`);
    if (!Array.isArray(posts) || posts.length === 0) return;

    let newOnPage = 0;
    for (const post of posts) {
      if (Date.parse(post.date) < oldest) return; // liste triée du plus récent au plus ancien : le reste est trop vieux
      if (await isAlreadyCollected(env, source.id, String(post.id))) continue;
      if (newItems >= MAX_NEW_ITEMS_PER_RUN) return; // le reste est repris au passage suivant
      await enqueueRawItem(env, source.id, source.name, String(post.id), "json", JSON.stringify(post), "application/json; charset=utf-8", post.link);
      newItems++;
      newOnPage++;
    }
    if (newOnPage === 0) return; // page entièrement connue : inutile d'aller plus loin
    if (posts.length < PER_PAGE) return;
  }
}
