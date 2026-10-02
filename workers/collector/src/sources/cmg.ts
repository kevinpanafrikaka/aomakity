import { fetchPage } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// Chambre des Mines de Guinée (cmg.com.gn), union patronale du secteur minier (~80 sociétés : CBG, Rusal, AngloGold, SMB, GAC, Chalco, SPIC...).
// Ajouté le 02/10/2026 sur décision de Kevin alors que sa rubrique « Marchés et appels d'offres » (page /publications, ancre #marches) est encore
// VIDE : elle ne contient que deux exemples de modèle (« les annonces ci-dessous sont des exemples à remplacer par les avis réels »). Le collecteur
// est branché d'avance pour récupérer les avis dès qu'ils seront publiés ; tant que ce texte d'exemple est présent, rien n'est enregistré.
// Une seule requête par passage, au plus toutes les 6 heures. robots.txt permissif (`Disallow:` vide). Depuis le bac à sable, le site répond en
// HTTP simple mais coupe parfois le HTTPS : on essaie HTTPS puis HTTP. À vérifier depuis un worker au premier passage (leçon J360/DGCMP).
const PAGE_HTTPS = "https://www.cmg.com.gn/publications";
const PAGE_HTTP = "http://www.cmg.com.gn/publications";
const MIN_HOURS_BETWEEN_RUNS = 6;

const MONTHS: Record<string, string> = {
  janvier: "01", fevrier: "02", mars: "03", avril: "04", mai: "05", juin: "06", juillet: "07", aout: "08", septembre: "09", octobre: "10", novembre: "11", decembre: "12",
};

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&rsquo;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

// « 12 octobre 2026 », « 12/10/2026 » ou « 2026-10-12 » -> « 2026-10-12 » ; « à préciser » ou vide -> null.
export function parseFrenchDate(value: string): string | null {
  const v = strip(value);
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const slash = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(v);
  if (slash) return `${slash[3]}-${(slash[2] as string).padStart(2, "0")}-${(slash[1] as string).padStart(2, "0")}`;
  const words = /(\d{1,2})(?:er)?\s+([a-z]+)\s+(\d{4})/.exec(v);
  const month = words ? MONTHS[words[2] as string] : undefined;
  return words && month ? `${words[3]}-${month}-${(words[1] as string).padStart(2, "0")}` : null;
}

export interface CmgTender {
  title: string;
  reference: string | null;
  published: string | null;
  deadline: string | null;
  open: boolean;
  link: string | null;
}

// Lecture de la section #marches : chaque avis est un bloc `<div class="tender">` (intitulé `tobj`, métadonnées `tmeta`, statut `tstatus`).
// `isPlaceholder` : le texte d'introduction dit encore que les annonces sont des exemples -> on n'enregistre rien.
export function parseTenders(html: string): { tenders: CmgTender[]; isPlaceholder: boolean } {
  const start = html.indexOf('id="marches"');
  if (start === -1) return { tenders: [], isPlaceholder: false };
  const end = html.indexOf("</section>", start);
  const section = html.slice(start, end === -1 ? undefined : end);
  const lead = decode(/<p class="lead-p">([\s\S]*?)<\/p>/.exec(section)?.[1]?.replace(/<[^>]+>/g, " ") ?? "");
  const isPlaceholder = /exemples?/.test(strip(lead)) && /remplacer/.test(strip(lead));

  const tenders: CmgTender[] = [];
  for (const block of section.split('<div class="tender">').slice(1)) {
    const title = decode(/<div class="tobj">([\s\S]*?)<\/div>/.exec(block)?.[1]?.replace(/<[^>]+>/g, " ") ?? "");
    if (!title) continue;
    const meta = /<div class="tmeta">([\s\S]*?)<\/div>/.exec(block)?.[1] ?? "";
    const field = (label: string) => {
      const m = new RegExp(`<strong>\\s*${label}[^<]*</strong>([\\s\\S]*?)(?:</span>|$)`, "i").exec(meta);
      return m ? decode((m[1] as string).replace(/<[^>]+>/g, " ")) : "";
    };
    const status = decode(/<span class="tstatus">([\s\S]*?)<\/span>/.exec(block)?.[1]?.replace(/<[^>]+>/g, " ") ?? "");
    const href = /<a [^>]*href="([^"#][^"]*)"/.exec(block)?.[1];
    tenders.push({
      title,
      reference: field("R[ée]f[ée]rence") || null,
      published: parseFrenchDate(field("Publi[ée] le")),
      deadline: parseFrenchDate(field("Date limite")),
      open: /ouvert/i.test(status),
      link: href ? new URL(decode(href), PAGE_HTTP).toString() : null,
    });
  }
  return { tenders, isPlaceholder };
}

async function fetchSection(): Promise<string> {
  try {
    return (await fetchPage(PAGE_HTTPS)).html;
  } catch {
    return (await fetchPage(PAGE_HTTP)).html;
  }
}

export async function collectCmg(env: Env, source: Source): Promise<void> {
  if (source.last_success_at) {
    const last = Date.parse(`${source.last_success_at.replace(" ", "T")}Z`);
    if (Number.isFinite(last) && Date.now() - last < MIN_HOURS_BETWEEN_RUNS * 3600_000) return;
  }
  const { tenders, isPlaceholder } = parseTenders(await fetchSection());
  if (isPlaceholder) return; // rubrique encore vide : seulement des exemples de modèle
  for (const tender of tenders) {
    if (!tender.open) continue;
    const itemId = (tender.reference ?? tender.title).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
    if (!itemId || (await isAlreadyCollected(env, source.id, itemId))) continue;
    await enqueueRawItem(env, source.id, source.name, itemId, "json", JSON.stringify({ itemId, ...tender }), "application/json; charset=utf-8", tender.link ?? `${PAGE_HTTPS}#marches`);
  }
}
