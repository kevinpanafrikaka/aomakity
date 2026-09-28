import { fetchJson } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// DGCMP protège son site avec l'anti-bot "sgcaptcha" (SiteGround) — vérifié le 25/09/2026.
// La page HTML /appels-doffres/ ET l'API REST native de WordPress (/wp-json/wp/v2/posts,
// pourtant une fonctionnalité standard non protégée quand on teste en curl depuis un poste
// normal) sont TOUTES LES DEUX bloquées dès qu'elles sont appelées depuis le runtime réel
// d'un Cloudflare Worker (header de réponse "sg-captcha: challenge", même comportement
// 202 + redirection /.well-known/sgcaptcha/ que la page HTML). SiteGround semble cibler
// les plages IP sortantes connues de Cloudflare Workers spécifiquement, indépendamment
// du endpoint appelé — un simple curl local n'est donc pas représentatif.
// Source désactivée (active=0) en conséquence. Code laissé en place, prêt à réactiver
// sans modification si DGCMP lève un jour cette protection, ou si Kevin met en place une
// vraie solution légitime (ex: un partenariat/accès API officiel côté DGCMP) — voir
// MEMORY.md pour le contexte complet. Ne pas retenter de proxy/contournement du sgcaptcha.
// Les 5 catégories retenues couvrent tous les types d'avis pertinents (voir
// extractor/src/parse/dgcmp.ts pour le mapping catégorie -> marketType) :
//   1 = Avis d'Appel d'Offres Ouvert, 83 = Appels d'Offres,
//   126 = Appel à Manifestation d'Intérêt, 127 = Appels d'Offres Restreint,
//   128 = Appels d'Offres Internationale.
const BASE_URL = "https://dgcmp.gov.gn/wp-json/wp/v2/posts";
const CATEGORY_IDS = [1, 83, 126, 127, 128];
const PAGE_SIZE = 50;
// Plafond de sécurité pour le premier run (base vide) — catalogue observé ~267 posts sur
// ces 5 catégories le 25/09/2026, donc 6 pages suffisent largement ; marge à 8.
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
      posts = await fetchJson<DgcmpPost[]>(buildUrl(page));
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
