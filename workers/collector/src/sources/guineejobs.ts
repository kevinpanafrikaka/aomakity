import { fetchJson } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// Guinée Jobs (guineejobs.com), portail d'emploi WordPress (thème Jobster) créé en août 2026. Ajouté le 01/10/2026 sur décision de Kevin,
// alors que sa rubrique « Appels d'offres » est encore VIDE (catégorie `job_category` 134, 0 annonce le 01/10/2026) : le collecteur est branché
// d'avance pour récupérer les avis dès qu'ils seront publiés. Un passage sans annonce coûte une seule requête.
// API REST publique de WordPress (type `job`), robots.txt permissif. Mêmes garde-fous que Pub-Guinée : 90 jours d'historique,
// 40 avis au plus par passage, User-Agent AOMakity, lien vers la page d'origine. À vérifier au premier avis réel : le contenu d'une annonce
// Jobster peut se trouver ailleurs que dans `content` (champs personnalisés), à regarder alors dans le JSON brut conservé dans R2.
const API = "https://guineejobs.com/wp-json/wp/v2/job";
const CATEGORY_ID = 134;
const PER_PAGE = 20;
const MAX_PAGES = 3;
const MAX_NEW_ITEMS_PER_RUN = 40;
const HISTORY_DAYS = 90;

interface WpJob {
  id: number;
  date: string;
  title: { rendered: string };
  link: string;
  content: { rendered: string };
}

export async function collectGuineeJobs(env: Env, source: Source): Promise<void> {
  const oldest = Date.now() - HISTORY_DAYS * 86_400_000;
  let newItems = 0;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const jobs = await fetchJson<WpJob[]>(`${API}?job_category=${CATEGORY_ID}&per_page=${PER_PAGE}&page=${page}&_fields=id,date,title,link,content`);
    if (!Array.isArray(jobs) || jobs.length === 0) return;

    let newOnPage = 0;
    for (const job of jobs) {
      if (Date.parse(job.date) < oldest) return; // trié du plus récent au plus ancien
      if (await isAlreadyCollected(env, source.id, String(job.id))) continue;
      if (newItems >= MAX_NEW_ITEMS_PER_RUN) return;
      await enqueueRawItem(env, source.id, source.name, String(job.id), "json", JSON.stringify(job), "application/json; charset=utf-8", job.link);
      newItems++;
      newOnPage++;
    }
    if (newOnPage === 0) return;
    if (jobs.length < PER_PAGE) return;
  }
}
