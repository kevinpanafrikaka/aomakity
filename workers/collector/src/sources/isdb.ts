import { fetchPage } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// BID / IsDB (Banque islamique de développement), section « Project Procurement » filtrée sur la Guinée (isdb.org/project-procurement/tenders?loc=GN),
// ajoutée le 02/10/2026 sur décision de Kevin. Site Drupal public, sans anti-robot, robots.txt sans règle sur cette section. ~60 avis Guinée de 2009 à
// 2026 (marchés des projets financés par la BID : routes, santé, éducation, électricité) dont des NOTIFICATIONS D'ATTRIBUTION (nom, pays et adresse du
// gagnant en champs structurés) et des avis d'appel à manifestation d'intérêt / d'appel d'offres. La liste est triée par date de clôture croissante ;
// on lit les listes « actifs » et « clôturés », puis la page de chaque avis nouveau (25 au plus par passage, 1,2 s entre deux pages).
// On ne garde que les avis dont la clôture est postérieure au 1er janvier 2025 (les plus anciens n'apportent rien au fil).
const BASE = "https://www.isdb.org";
const LIST = `${BASE}/project-procurement/tenders?loc=GN`;
const STATUSES = ["active", "closed"];
const MAX_LIST_PAGES = 4;
const MAX_DETAIL_PER_RUN = 25;
const PAUSE_MS = 1200;
const OLDEST_CLOSE = "2025-01-01";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&rsquo;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, " ")
    .trim();

const MONTHS: Record<string, string> = {
  january: "01", february: "02", march: "03", april: "04", may: "05", june: "06", july: "07", august: "08", september: "09", october: "10", november: "11", december: "12",
};

// « 26 June 2026 » -> « 2026-06-26 ».
export function parseEnglishDate(value: string | null | undefined): string | null {
  const m = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(value ?? "");
  const month = m ? MONTHS[(m[2] as string).toLowerCase()] : undefined;
  return m && month ? `${m[3]}-${month}-${(m[1] as string).padStart(2, "0")}` : null;
}

export interface ListedTender {
  nid: string;
  path: string;
  title: string;
  type: string | null;
  closing: string | null;
}

export function parseList(html: string): ListedTender[] {
  const out: ListedTender[] = [];
  for (const block of html.split('<article role="article"').slice(1)) {
    const nid = /data-nid="(\d+)"/.exec(block)?.[1];
    const link = /<h2><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block);
    if (!nid || !link) continue;
    const type = /vocabulary-tender-type[^>]*>\s*([^<]+?)\s*</.exec(block)?.[1] ?? null;
    out.push({
      nid,
      path: decode(link[1] as string),
      title: decode((link[2] as string).replace(/<[^>]+>/g, " ")),
      type: type ? decode(type) : null,
      closing: parseEnglishDate(/field--name-field-close-date[\s\S]*?<time[^>]*>([^<]+)</.exec(block)?.[1]),
    });
  }
  return out;
}

export interface TenderDetail {
  issued: string | null;
  closing: string | null;
  type: string | null;
  projectCode: string | null;
  projectTitle: string | null;
  email: string | null;
  pdfUrls: string[];
  awardName: string | null;
  awardCountry: string | null;
  awardAddress: string | null;
  body: string;
}

// Valeur d'un champ Drupal `field--name-<name>` (le premier `field--item` après son libellé).
function field(html: string, name: string): string | null {
  const start = html.indexOf(`field--name-${name}`);
  if (start === -1) return null;
  const item = /field--item">([\s\S]*?)<\/div>/.exec(html.slice(start, start + 4000));
  const text = item ? decode((item[1] as string).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ") : "";
  return text || null;
}

export function parseDetail(html: string): TenderDetail {
  const pdfUrls = [...new Set([...html.matchAll(/href="(https:\/\/www\.isdb\.org\/project-procurement\/sites\/pproc\/files\/[^"]+\.pdf)"/gi)].map((m) => decode(m[1] as string)))];
  const descStart = html.indexOf("field--name-field-description");
  const afterTag = descStart === -1 ? "" : html.slice(descStart, descStart + 60_000).split("</article>")[0] ?? "";
  const rawBody = afterTag.slice(afterTag.indexOf(">") + 1); // saute la fin de la balise `field--name-field-description ... item">`
  const body = decode(
    rawBody
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ")
      .replace(/<\/(p|div|li|tr|h\d)>|<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\n\s*\n+/g, "\n")
    .replace(/ *\n */g, "\n")
    .trim();
  const lowestTitle = (label: string) => new RegExp(`field--label">${label}</div>\\s*<div class="field--item">([\\s\\S]*?)</div>`).exec(html)?.[1];
  return {
    issued: parseEnglishDate(field(html, "field-issue-date")),
    closing: parseEnglishDate(field(html, "field-close-date")),
    type: field(html, "field-tender-type"),
    projectCode: field(html, "field-project-code"),
    projectTitle: field(html, "field-project-title") ?? (lowestTitle("Project title") ? decode((lowestTitle("Project title") as string).replace(/<[^>]+>/g, " ")) : null),
    email: field(html, "field-email"),
    pdfUrls,
    awardName: field(html, "field-contract-award-name"),
    awardCountry: field(html, "field-contract-award-country"),
    awardAddress: field(html, "field-contract-award-address"),
    body,
  };
}

export async function collectIsdb(env: Env, source: Source): Promise<void> {
  const seen = new Map<string, ListedTender>();
  for (const status of STATUSES) {
    for (let page = 0; page < MAX_LIST_PAGES; page++) {
      const items = parseList((await fetchPage(`${LIST}&status=${status}&page=${page}`)).html);
      await sleep(PAUSE_MS);
      if (items.length === 0) break;
      for (const item of items) if (!seen.has(item.nid)) seen.set(item.nid, item);
    }
  }
  if (seen.size === 0) throw new Error("IsDB : aucune annonce trouvée dans la liste (page changée ?)");

  let opened = 0;
  for (const item of seen.values()) {
    if (item.closing && item.closing < OLDEST_CLOSE) continue;
    if (await isAlreadyCollected(env, source.id, item.nid)) continue;
    if (opened >= MAX_DETAIL_PER_RUN) return; // le reste est repris au passage suivant
    opened++;
    const url = item.path.startsWith("http") ? item.path : `${BASE}${item.path}`;
    const detail = parseDetail((await fetchPage(url)).html);
    await sleep(PAUSE_MS);
    const raw = { nid: item.nid, title: item.title, link: url, listType: item.type, listClosing: item.closing, ...detail };
    await enqueueRawItem(env, source.id, source.name, item.nid, "json", JSON.stringify(raw), "application/json; charset=utf-8", url);
  }
}
