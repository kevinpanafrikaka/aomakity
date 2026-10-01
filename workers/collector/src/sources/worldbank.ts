import { fetchJson } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// Banque mondiale (avis de passation des marchés), ajoutée le 01/10/2026 sur décision de Kevin. API ouverte, sans clé :
// search.worldbank.org/api/v2/procnotices, jeu de données « World Bank Procurement Notices » sous licence CC BY 4.0 (mention de la source
// obligatoire : voir la description de la fiche, migration 043). Filtre pays : project_ctry_name=Guinea (1 662 avis en tout, ~7 opportunités par mois).
// On garde les appels à manifestation d'intérêt et les invitations à soumissionner (opportunités), ainsi que les attributions (Contract Award :
// gagnant, prix signé, offres des concurrents), enregistrées comme avis « attribution » donc masquées du fil et lues pour la page Résultats.
// L'avis général de passation est un plan, pas un appel d'offres : ignoré pour l'instant.
// Politesse (conditions de l'API : volume raisonnable) : un seul passage par jour, 1 à 3 requêtes de 100 avis, User-Agent AOMakity.
const API = "https://search.worldbank.org/api/v2/procnotices";
const ROWS = 100;
const MAX_PAGES = 3;
const HISTORY_DAYS = 120;
const MAX_NEW_ITEMS_PER_RUN = 120;
const MIN_HOURS_BETWEEN_RUNS = 20;
const KEPT_TYPES = new Set(["Request for Expression of Interest", "Invitation for Bids", "Contract Award"]);

interface WbNotice {
  id: string;
  notice_type: string;
  submission_date?: string;
  [key: string]: unknown;
}

export async function collectWorldBank(env: Env, source: Source): Promise<void> {
  if (source.last_success_at) {
    const last = Date.parse(`${source.last_success_at.replace(" ", "T")}Z`);
    if (Number.isFinite(last) && Date.now() - last < MIN_HOURS_BETWEEN_RUNS * 3600_000) return;
  }
  const oldest = Date.now() - HISTORY_DAYS * 86_400_000;
  let newItems = 0;

  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await fetchJson<{ procnotices?: Record<string, WbNotice> | WbNotice[] }>(
      `${API}?format=json&rows=${ROWS}&os=${page * ROWS}&project_ctry_name=Guinea&srt=submission_date&order=desc`
    );
    const notices = Array.isArray(data.procnotices) ? data.procnotices : Object.values(data.procnotices ?? {});
    if (notices.length === 0) return;

    for (const notice of notices) {
      if (notice.submission_date && Date.parse(notice.submission_date) < oldest) return; // trié du plus récent au plus ancien
      if (!KEPT_TYPES.has(notice.notice_type)) continue;
      if (await isAlreadyCollected(env, source.id, notice.id)) continue;
      if (newItems >= MAX_NEW_ITEMS_PER_RUN) return; // le reste est repris au passage suivant
      await enqueueRawItem(env, source.id, source.name, notice.id, "json", JSON.stringify(notice), "application/json; charset=utf-8", noticeUrl(notice.id));
      newItems++;
    }
    if (notices.length < ROWS) return;
  }
}

// Page de l'avis sur le site de la Banque (adresse de la forme .../procurement-detail/OP00xxxxxx).
export function noticeUrl(id: string): string {
  return `https://projects.worldbank.org/en/projects-operations/procurement-detail/${encodeURIComponent(id)}`;
}
