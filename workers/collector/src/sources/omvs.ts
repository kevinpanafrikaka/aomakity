import { fetchJson } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// OMVS (Organisation pour la Mise en Valeur du fleuve Sénégal, omvs.org) : la Guinée est un des 4 États membres (avec le Mali, la Mauritanie et le
// Sénégal) ; ses projets (eau potable rurale, navigation, énergie, semences) couvrent aussi le bassin guinéen. Ajouté le 02/10/2026 sur décision de
// Kevin. Site WordPress, API REST publique (robots.txt permissif). Les avis sont des articles : certains dans la catégorie « Appels d'offre » (51),
// d'autres dans « Actualités » (45) ; on lit les articles récents et on ne garde que ceux dont le TITRE annonce un appel d'offres, une manifestation
// d'intérêt, une sollicitation ou un report (les recrutements de personnel sont écartés). Les avis « Pays : Mali / Sénégal / Mauritanie » (un même
// appel d'offres est publié une fois par pays) ne concernent pas la Guinée : écartés. 180 jours d'historique, 40 articles au plus par passage.
const API = "https://www.omvs.org/wp-json/wp/v2/posts";
const PER_PAGE = 30;
const MAX_PAGES = 2;
const HISTORY_DAYS = 180;
const MAX_NEW_PER_RUN = 40;

interface WpPost {
  id: number;
  date: string;
  title: { rendered: string };
  link: string;
  content: { rendered: string };
}

const strip = (s: string) => s.replace(/&#?\w+;/g, "'").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

export function isTenderNotice(title: string): boolean {
  const t = strip(title.replace(/<[^>]+>/g, " "));
  if (/recrutement|candidature|offre d.emploi|poste de/.test(t) && !/consultant|cabinet|bureau d.etude/.test(t)) return false;
  return /appel d.offre|appel a manifestation|manifestation d.interet|sollicitation|avis de report|accord-cadre|dossier d.appel|prequalification/.test(t);
}

// Un même avis est publié une fois par pays (« Pays : Mali ») : on garde les avis régionaux et ceux de Guinée.
export function concernsGuinea(contentHtml: string): boolean {
  const text = strip(textOf(contentHtml));
  const country = /pays\s*:\s*([a-z' -]+?)(?:\s+projet|\s+intitule|\s+mission|\s*$|\.)/.exec(text)?.[1]?.trim();
  if (!country) return true;
  return /guinee|regional|bassin|omvs/.test(country) && !/bissau|equatorial/.test(country);
}

export async function collectOmvs(env: Env, source: Source): Promise<void> {
  const oldest = Date.now() - HISTORY_DAYS * 86_400_000;
  let added = 0;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const posts = await fetchJson<WpPost[]>(`${API}?per_page=${PER_PAGE}&page=${page}&orderby=date&order=desc&_fields=id,date,title,link,content`);
    if (!Array.isArray(posts) || posts.length === 0) return;
    for (const post of posts) {
      if (Date.parse(post.date) < oldest) return;
      if (!isTenderNotice(post.title.rendered) || !concernsGuinea(post.content.rendered)) continue;
      if (await isAlreadyCollected(env, source.id, String(post.id))) continue;
      if (added >= MAX_NEW_PER_RUN) return;
      await enqueueRawItem(env, source.id, source.name, String(post.id), "json", JSON.stringify(post), "application/json; charset=utf-8", post.link);
      added++;
    }
    if (posts.length < PER_PAGE) return;
  }
}
