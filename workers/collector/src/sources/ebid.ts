import { fetchPage } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// EBID / BIDC (Banque d'investissement et de développement de la CEDEAO, Lomé), rubrique « Procurement » de bidc-ebid.org. Ajouté le 02/10/2026 sur
// décision de Kevin. La Guinée est un État membre : ses marchés (consultants, services, fournitures, travaux de la banque) sont ouverts aux
// entreprises des États membres. Une seule page WordPress : un tableau « Description / Deadline / Status » avec un lien de téléchargement
// (PDF ou DOCX) par ligne. On ne garde que les lignes « Ongoing » (les « Archived » sont ignorées). robots.txt : aucune règle bloquante.
// Une requête par passage, au plus toutes les 6 heures.
const PAGE = "https://www.bidc-ebid.org/en/procurement/";
const MIN_HOURS_BETWEEN_RUNS = 6;

const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };

const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&rsquo;|&#8217;/g, "'").replace(/&#8211;/g, "–").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/\s+/g, " ").trim();

// « 31 Aug 2026 », « 7-May-2025 », « 30 April 2025 » -> « 2026-08-31 » ; « 2026 » seul (pas de jour) -> null.
export function parseEnglishDate(value: string): string | null {
  const m = /(\d{1,2})[\s-]+([A-Za-z]{3})[a-z]*[\s-]+(\d{4})/.exec(value);
  const month = m ? MONTHS[(m[2] as string).toLowerCase()] : undefined;
  return m && month ? `${m[3]}-${month}-${(m[1] as string).padStart(2, "0")}` : null;
}

export interface EbidRow {
  title: string;
  link: string | null;
  deadline: string | null;
  status: string;
}

export function parseRows(html: string): EbidRow[] {
  const rows: EbidRow[] = [];
  for (const tr of html.split(/<tr[\s>]/).slice(1)) {
    const cells = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1] as string);
    if (cells.length < 4) continue;
    const description = cells[1] as string;
    const title = decode(description.replace(/<br\s*\/?>[\s\S]*$/i, "").replace(/<[^>]+>/g, " "));
    const href = /href="(https?:\/\/[^"]+)"/.exec(description)?.[1] ?? null;
    if (!title) continue;
    rows.push({ title, link: href, deadline: parseEnglishDate(decode((cells[2] as string).replace(/<[^>]+>/g, " "))), status: decode((cells[3] as string).replace(/<[^>]+>/g, " ")) });
  }
  return rows;
}

export async function collectEbid(env: Env, source: Source): Promise<void> {
  if (source.last_success_at) {
    const last = Date.parse(`${source.last_success_at.replace(" ", "T")}Z`);
    if (Number.isFinite(last) && Date.now() - last < MIN_HOURS_BETWEEN_RUNS * 3600_000) return;
  }
  const rows = parseRows((await fetchPage(PAGE)).html);
  if (rows.length === 0) throw new Error("EBID : aucune ligne trouvée dans le tableau des marchés (page changée ?)");
  for (const row of rows) {
    if (!/ongoing/i.test(row.status)) continue;
    const key = (row.link ?? row.title).replace(/^https?:\/\/[^/]+/, "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
    if (!key || (await isAlreadyCollected(env, source.id, key))) continue;
    await enqueueRawItem(env, source.id, source.name, key, "json", JSON.stringify({ itemId: key, ...row }), "application/json; charset=utf-8", row.link ?? PAGE);
  }
}
