import { fetchJson } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// Presse guinéenne en ligne (02/10/2026, décision de Kevin) : plusieurs journaux WordPress publient dans leur rubrique « Annonces » les avis payés
// d'entreprises et d'organismes (CBG, Fondation Orange Guinée, SONAP, GUICOPRES/Kakandé Immo, AGRASC, routes nationales...) — des appels d'offres
// PRIVÉS ou publics introuvables ailleurs. Une source par journal (fiche et provenance propres) mais un seul code. API REST publique de WordPress,
// robots.txt permissif sur les quatre sites. On lit la rubrique d'annonces (quelques centaines d'articles), on garde les articles dont le TITRE annonce un
// appel d'offres, une manifestation d'intérêt, une sollicitation, une présélection ou un procès-verbal d'ouverture des plis (-> Résultats), et on écarte
// les offres d'emploi, les articles politiques et les articles trop courts (annonces en image, sans texte). 120 jours d'historique, 40 articles au plus
// par passage. Un même avis publié par plusieurs journaux est dédoublonné par l'étape de dédoublonnage des sources.
export interface PressSite {
  api: string;
  categories: number[];
}

const SITES: Record<string, PressSite> = {
  src_visionguinee: { api: "https://www.visionguinee.info/wp-json/wp/v2/posts", categories: [1] },
  src_guinee7: { api: "https://www.guinee7.com/wp-json/wp/v2/posts", categories: [93] },
  src_guinee360: { api: "https://www.guinee360.com/wp-json/wp/v2/posts", categories: [5] },
  src_lerevelateur224: { api: "https://www.lerevelateur224.com/wp-json/wp/v2/posts", categories: [882] },
};

const PER_PAGE = 40;
const MAX_PAGES = 4;
const MIN_HOURS_BETWEEN_RUNS = 3;
const HISTORY_DAYS = 120;
const MAX_NEW_PER_RUN = 40;
const MIN_BODY_CHARS = 150;

interface WpPost {
  id: number;
  date: string;
  title: { rendered: string };
  link: string;
  content: { rendered: string };
}

// Les titres de l'API WordPress contiennent des entités (`d&rsquo;appel`) : on les remplace par une apostrophe avant de comparer.
const strip = (s: string) => s.replace(/&#?\w+;/g, "'").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

// Le titre annonce-t-il un avis de marché ? « consultation » seul est ambigu (consultations politiques) : il faut alors « appel d'offres » dans le texte.
export function isTenderArticle(title: string, bodyText: string): boolean {
  const t = strip(title.replace(/<[^>]+>/g, " "));
  const body = strip(bodyText);
  if (/offre d.emploi|offres d.emploi|recrute |recrutement|concours|bourse/.test(t) && !/consultant|cabinet|bureau d.etude|prestataire|agence de communication/.test(t)) return false;
  if (/appel d.offre|appels d.offre|manifestation d.interet|sollicitation|preselection|avis de marche|dossier d.appel|proces-verbal d.ouverture|pv d.ouverture|appel a propositions|avis de pre/.test(t)) return true;
  if (/appel a candidature/.test(t) && /entreprise|cabinet|prestataire|fournisseur|bureau/.test(t)) return true; // sélection d'entreprises ou de cabinets (pas de simples recrutements de personnel)
  return /consultation/.test(t) && /appel d.offre|dossier d.appel|avis d.appel/.test(body);
}

export async function collectPress(env: Env, source: Source): Promise<void> {
  const site = SITES[source.id];
  if (!site) throw new Error(`Journal inconnu : ${source.id}`);
  if (source.last_success_at) {
    const last = Date.parse(`${source.last_success_at.replace(" ", "T")}Z`);
    if (Number.isFinite(last) && Date.now() - last < MIN_HOURS_BETWEEN_RUNS * 3600_000) return; // les rubriques d'annonces changent peu : un passage toutes les 3 h
  }
  const oldest = Date.now() - HISTORY_DAYS * 86_400_000;
  let added = 0;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const cats = site.categories.join(",");
    const posts = await fetchJson<WpPost[]>(`${site.api}?categories=${cats}&per_page=${PER_PAGE}&page=${page}&orderby=date&order=desc&_fields=id,date,title,link,content`);
    if (!Array.isArray(posts) || posts.length === 0) return;
    for (const post of posts) {
      if (Date.parse(post.date) < oldest) return;
      const body = textOf(post.content.rendered);
      if (body.length < MIN_BODY_CHARS || !isTenderArticle(post.title.rendered, body)) continue;
      if (await isAlreadyCollected(env, source.id, String(post.id))) continue;
      if (added >= MAX_NEW_PER_RUN) return;
      await enqueueRawItem(env, source.id, source.name, String(post.id), "json", JSON.stringify(post), "application/json; charset=utf-8", post.link);
      added++;
    }
    if (posts.length < PER_PAGE) return;
  }
}

export const collectVisionGuinee = collectPress;
export const collectGuinee7 = collectPress;
export const collectGuinee360 = collectPress;
export const collectLeRevelateur224 = collectPress;
