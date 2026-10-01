import { fetchJson, fetchPage } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// Enabel (agence belge de développement, enabel.be/fr/marches-publics/), ajouté le 01/10/2026 sur décision de Kevin. ~27 marchés pour la Guinée en
// 3 ans (1 ouvert le 01/10/2026). L'API REST de WordPress liste TOUS les pays (1 642 marchés) sans indiquer le pays ni le contenu : on lit la liste
// récente (1 requête), puis la page de chaque marché nouveau pour y lire « Pays : », la date de clôture, le statut et le PDF du cahier des charges.
// Les marchés d'un autre pays ou déjà fermés laissent un marqueur dans R2 (`skip-<id>`) pour ne pas rouvrir leur page à chaque passage.
// Garde-fous : robots.txt permissif, 120 jours d'historique, 40 pages ouvertes au plus par passage, 1,2 s entre deux pages, User-Agent AOMakity.
const API = "https://www.enabel.be/fr/wp-json/wp/v2/tenders";
const PER_PAGE = 100;
const MAX_LIST_PAGES = 2;
const HISTORY_DAYS = 120;
const MAX_DETAIL_PER_RUN = 40;
const PAUSE_MS = 1200;
const COUNTRY = "guinée";

interface WpTender {
  id: number;
  date: string;
  title: { rendered: string };
  link: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const MONTHS: Record<string, string> = {
  january: "01", february: "02", march: "03", april: "04", may: "05", june: "06",
  july: "07", august: "08", september: "09", october: "10", november: "11", december: "12",
};

// « 23 October 2026 11:00 » -> « 2026-10-23 » (l'heure n'est pas conservée : la date limite est stockée au jour près).
export function parseClosing(value: string): string | null {
  const m = /(\d{1,2})\s+([A-Za-zéèûôî]+)\s+(\d{4})/.exec(value);
  const month = m ? MONTHS[(m[2] as string).toLowerCase()] : undefined;
  if (!m || !month) return null;
  return `${m[3]}-${month}-${(m[1] as string).padStart(2, "0")}`;
}

export interface EnabelDetail {
  reference: string | null;
  country: string | null;
  closing: string | null;
  open: boolean;
  pdfUrl: string | null;
}

// Lecture de la page d'un marché : « GIN24003-10162 - … Pays : | Guinée | Date de clôture : | 23 October 2026 11:00 | Status : | Ouvert | … ».
export function parseDetail(html: string): EnabelDetail {
  const main = (/<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ");
  const text = main.replace(/<[^>]+>/g, "|").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  const field = (label: RegExp) => (label.exec(text)?.[1] ?? "").replace(/\|/g, " ").trim();
  const reference = /\b([A-Z]{2,4}\d{2}\d{3}-\d{5})\b/.exec(text)?.[1] ?? null;
  const status = field(/Status\s*:\s*\|*\s*([^|]+)/i);
  const pdf = /href="(https:\/\/www\.enabel\.be\/app\/uploads\/[^"]+\.pdf)"/i.exec(html)?.[1] ?? null;
  return {
    reference,
    country: field(/Pays\s*:\s*\|*\s*([^|]+)/i) || null,
    closing: parseClosing(field(/Date de cl[oô]ture\s*:\s*\|*\s*([^|]+)/i)),
    open: /ouvert/i.test(status),
    pdfUrl: pdf,
  };
}

export async function collectEnabel(env: Env, source: Source): Promise<void> {
  const oldest = Date.now() - HISTORY_DAYS * 86_400_000;
  let opened = 0;

  for (let page = 1; page <= MAX_LIST_PAGES; page++) {
    const tenders = await fetchJson<WpTender[]>(`${API}?per_page=${PER_PAGE}&page=${page}&_fields=id,date,title,link`);
    if (!Array.isArray(tenders) || tenders.length === 0) return;

    for (const tender of tenders) {
      if (Date.parse(tender.date) < oldest) return; // trié du plus récent au plus ancien
      const id = String(tender.id);
      if (await isAlreadyCollected(env, source.id, id)) continue;
      const skipKey = `raw/${source.id}/skip-${id}`;
      if (await env.RAW.head(skipKey)) continue;
      if (opened >= MAX_DETAIL_PER_RUN) return; // le reste est repris au passage suivant
      opened++;

      const detail = parseDetail((await fetchPage(tender.link)).html);
      await sleep(PAUSE_MS);
      const inGuinea = (detail.country ?? "").toLowerCase() === COUNTRY;
      if (!inGuinea || !detail.open) {
        await env.RAW.put(skipKey, detail.country ?? "?"); // autre pays ou déjà fermé : on n'y revient pas
        continue;
      }
      const raw = { id: tender.id, date: tender.date, title: tender.title.rendered, link: tender.link, ...detail };
      await enqueueRawItem(env, source.id, source.name, id, "json", JSON.stringify(raw), "application/json; charset=utf-8", tender.link);
    }
    if (tenders.length < PER_PAGE) return;
  }
}
