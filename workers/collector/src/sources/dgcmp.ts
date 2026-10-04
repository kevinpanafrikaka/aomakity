import { fetchJsonWithFallback } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// DGCMP protège son site avec l'anti-bot "sgcaptcha" (SiteGround).
// Nous utilisons fetchJsonWithFallback qui passe par Cloudflare Browser Rendering (Puppeteer),
// puis bascule automatiquement sur l'API WebScraping.AI si une clé de secours est configurée.
const BASE_URL = "https://dgcmp.gov.gn/wp-json/wp/v2/posts";
const CATEGORY_IDS = [1, 83, 119, 126, 127, 128];
const PAGE_SIZE = 50;
const MAX_PAGES = 8;

export interface DgcmpPost {
  id: number;
  date: string;
  link: string;
  slug: string;
  title: { rendered: string };
  content: { rendered: string };
  categories: number[];
}

function buildUrl(page: number): string {
  const params = new URLSearchParams({
    categories: CATEGORY_IDS.join(","),
    orderby: "date",
    order: "desc",
    per_page: String(PAGE_SIZE),
    page: String(page),
    _fields: "id,date,link,slug,title,content,categories",
  });
  return `${BASE_URL}?${params.toString()}`;
}

export async function collectDgcmp(env: Env, source: Source): Promise<void> {
  for (let page = 1; page <= MAX_PAGES; page++) {
    let posts: DgcmpPost[];
    try {
      posts = await fetchJsonWithFallback<DgcmpPost[]>(env, buildUrl(page));
    } catch (err) {
      // L'API REST WordPress renvoie une erreur (400 rest_post_invalid_page_number) quand
      // on dépasse la dernière page — fin normale de la pagination, pas une vraie panne.
      // Sur la page 1, une erreur est en revanche une vraie panne à remonter.
      if (page > 1) return;
      throw err;
    }
    if (posts.length === 0) return;

    for (const post of posts) {
      const itemId = String(post.id);
      if (await isAlreadyCollected(env, source.id, itemId)) {
        // Triée par date décroissante : tout le reste de la liste est déjà connu aussi.
        return;
      }
      await enqueueRawItem(
        env,
        source.id,
        source.name,
        itemId,
        "json",
        JSON.stringify(post),
        "application/json",
        post.link
      );
    }
  }
}
