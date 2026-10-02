import { fetchPage } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// CEDEAO / ECOWAS (ecowas.int/procurement), ajouté le 02/10/2026 sur décision de Kevin. La Guinée est un État membre ; les marchés de la Commission
// sont ouverts aux entreprises de la Communauté. Volume faible (4 avis ouverts le 02/10/2026), souvent à Abuja ou dans un autre pays membre.
// Pages publiques WordPress, sans anti-robot, robots.txt permissif. Trois listes (fournitures, travaux, services intellectuels) + subventions ;
// la page de chaque avis nouveau et OUVERT donne la date de publication et le PDF. Les avis fermés laissent un marqueur R2 (`skip-<slug>`).
// Garde-fous : 30 pages ouvertes au plus par passage, 1,2 s entre deux requêtes, User-Agent AOMakity.
const BASE = "https://www.ecowas.int/procurement";
const LISTS = [
  { path: "procurement_m/goods/", label: "Fournitures" },
  { path: "procurement_m/works/", label: "Travaux" },
  { path: "procurement_m/intellectual-services/", label: "Services intellectuels" },
  { path: "grants_m/", label: "Subventions" },
];
const MAX_DETAIL_PER_RUN = 30;
const PAUSE_MS = 1200;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

// « 29 Oct 2026 » ou « Sep 21, 2026 » -> « 2026-10-29 ».
export function parseEnglishDate(value: string): string | null {
  const dayFirst = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/.exec(value);
  if (dayFirst) {
    const month = MONTHS[(dayFirst[2] as string).toLowerCase()];
    if (month) return `${dayFirst[3]}-${month}-${(dayFirst[1] as string).padStart(2, "0")}`;
  }
  const monthFirst = /([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(value);
  if (monthFirst) {
    const month = MONTHS[(monthFirst[1] as string).toLowerCase()];
    if (month) return `${monthFirst[3]}-${month}-${(monthFirst[2] as string).padStart(2, "0")}`;
  }
  return null;
}

export interface ListedNotice {
  url: string;
  slug: string;
  title: string;
  closing: string | null;
  open: boolean;
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#8211;/g, "–").replace(/&#8217;|&rsquo;/g, "’").replace(/&#8220;|&#8221;/g, '"').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, " ").trim();

// Lecture d'une liste : une carte `ev-card` par avis (lien, intitulé, « Closing date: … », badge Open / Closed).
export function parseList(html: string): ListedNotice[] {
  const notices: ListedNotice[] = [];
  for (const card of html.split(/<article class="ev-card/).slice(1)) {
    const block = card.slice(0, card.indexOf("</article>") === -1 ? card.length : card.indexOf("</article>"));
    const url = /<a class="ev-link" href="([^"]+)"/.exec(block)?.[1];
    const title = /<h3 class="ev-title">([\s\S]*?)<\/h3>/.exec(block)?.[1];
    if (!url || !title) continue;
    const slug = url.replace(/\/$/, "").split("/").pop() ?? "";
    const closing = parseEnglishDate(/Closing date:\s*([^<]+)/i.exec(block)?.[1] ?? "");
    notices.push({ url, slug, title: decode(title.replace(/<[^>]+>/g, " ")), closing, open: /ev-open|ev-badge-open/.test(block.slice(0, 120)) || /ev-badge-open/.test(block) });
  }
  return notices;
}

// Page d'un avis : date de publication (« Sep 21, 2026 ») et pièces jointes PDF.
export function parseNoticePage(html: string): { published: string | null; pdfUrl: string | null } {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, "|").replace(/\s+/g, " ");
  const published = parseEnglishDate(/([A-Z][a-z]{2,8}\s+\d{1,2},\s+\d{4})[\s|]*\d+\s*min read/.exec(text)?.[1] ?? "");
  const pdfUrl = /href="(https:\/\/www\.ecowas\.int\/wp-content\/uploads\/[^"]+\.pdf)"/i.exec(html)?.[1] ?? null;
  return { published, pdfUrl };
}

export async function collectEcowas(env: Env, source: Source): Promise<void> {
  let opened = 0;
  for (const list of LISTS) {
    const notices = parseList((await fetchPage(`${BASE}/${list.path}`)).html);
    await sleep(PAUSE_MS);
    for (const notice of notices) {
      if (await isAlreadyCollected(env, source.id, notice.slug)) continue;
      const skipKey = `raw/${source.id}/skip-${notice.slug}`;
      if (await env.RAW.head(skipKey)) continue;
      if (!notice.open || (notice.closing && notice.closing < new Date().toISOString().slice(0, 10))) {
        await env.RAW.put(skipKey, "closed");
        continue;
      }
      if (opened >= MAX_DETAIL_PER_RUN) return;
      opened++;
      const detail = parseNoticePage((await fetchPage(notice.url)).html);
      await sleep(PAUSE_MS);
      const raw = { slug: notice.slug, title: notice.title, link: notice.url, category: list.label, closing: notice.closing, ...detail };
      await enqueueRawItem(env, source.id, source.name, notice.slug, "json", JSON.stringify(raw), "application/json; charset=utf-8", notice.url);
    }
  }
}
