import type { Env, Source } from "../types";

// Projets de développement en Guinée (02/10/2026, décision de Kevin) : données ouvertes IATI (standard de transparence de l'aide), lues via l'API
// publique de d-portal.org (sans clé ni anti-robot). On garde les organismes de l'ONU et les grands bailleurs multilatéraux ; les projets
// terminés depuis plus de 6 mois sont ignorés. Un passage par jour, quelques requêtes seulement.
const API = "https://d-portal.org/q.json";
const MIN_HOURS_BETWEEN_RUNS = 20;
const DAY_MS = 86400_000;

// Organismes retenus (identifiant IATI -> nom court affiché). Les autres bailleurs (États, ONG) pourront être ajoutés plus tard.
const PUBLISHERS: Record<string, string> = {
  "XM-DAC-41114": "PNUD",
  "XM-DAC-41122": "UNICEF",
  "XI-IATI-UNPF": "Fonds communs de l'ONU",
  "XM-DAC-928": "OMS",
  "XM-DAC-41301": "FAO",
  "XM-DAC-41140": "PAM",
  "XM-DAC-41304": "UNESCO",
  "XM-DAC-41123": "ONUDI",
  "XM-DAC-41302": "OIT",
  "XM-DAC-41108": "FIDA",
  "XM-DAC-47066": "OIM",
  "XM-DAC-45001": "Centre du commerce international",
  "XM-DAC-41111": "FENU",
  "XM-DAC-41116": "PNUE",
  "XM-DAC-41149": "Bureau de coordination du développement de l'ONU",
  "44000": "Banque mondiale",
  "XI-IATI-WBTF": "Banque mondiale (fonds fiduciaires)",
  "XM-DAC-46002": "Banque africaine de développement",
  "XM-DAC-46025": "Banque islamique de développement",
  "47122": "Gavi",
  "47045": "Fonds mondial",
  "XM-DAC-41317": "Fonds vert pour le climat",
  "XI-BRIDGE-6385676864": "Fonds pour l'environnement mondial",
  // Ajoutés le 03/10/2026 (demande de Kevin) : Union européenne, USAID, Allemagne (BMZ, qui finance la GIZ) et AFD.
  // USAID retirée le 09/10/2026 (demande de Kevin) : l'agence a été dissoute en 2025, ses prévisions IATI n'étaient
  // plus fiables (ex. src US-GOV-1-72067422CA00003, date de dépôt « aujourd'hui » sans aucun AO réel correspondant).
  "XI-IATI-EC_INTPA": "Union européenne (DG INTPA)",
  "XI-IATI-EC_FPI": "Union européenne (FPI)",
  "DE-1": "Allemagne (BMZ / GIZ)",
  "FR-3": "Agence française de développement",
};

// Deux identifiants IATI d'un même organisme : un seul filtre dans la page.
const REF_ALIAS: Record<string, string> = {};

// Fiche Émetteur (buyers.id) de chaque bailleur, pour que la carte du projet affiche son logo/sa fiche quand elle
// existe (08/10/2026, demande de Kevin : « ajoute ces entités dans AOM World »). 7 bailleurs avaient déjà une
// fiche créée pour d'autres raisons (ex. PNUD apparaît aussi comme acheteur direct d'un AO) — réutilisées telles
// quelles, vérifié par recherche de nom avant migration 069 plutôt que deviné. Banque mondiale (comptes 44000 et
// fonds fiduciaires XI-IATI-WBTF) et Union européenne (DG INTPA et FPI) partagent une seule fiche chacune.
const PUBLISHER_BUYER: Record<string, string> = {
  "XM-DAC-41114": "buyer_pnud",
  "XM-DAC-41122": "buyer_unicef",
  "XI-IATI-UNPF": "buyer_fonds-communs-de-l-onu",
  "XM-DAC-928": "buyer_oms",
  "XM-DAC-41301": "buyer_fao",
  "XM-DAC-41140": "buyer_pam",
  "XM-DAC-41304": "buyer_unesco",
  "XM-DAC-41123": "buyer_onudi",
  "XM-DAC-41302": "buyer_oit",
  "XM-DAC-41108": "buyer_fida",
  "XM-DAC-47066": "buyer_oim",
  "XM-DAC-45001": "buyer_centre-du-commerce-international",
  "XM-DAC-41111": "buyer_fenu",
  "XM-DAC-41116": "buyer_pnue",
  "XM-DAC-41149": "buyer_bureau-de-coordination-du-developpement-de-l-onu",
  "44000": "buyer_banque-mondiale",
  "XI-IATI-WBTF": "buyer_banque-mondiale",
  "XM-DAC-46002": "buyer_banque-africaine-de-developpement",
  "XM-DAC-46025": "buyer_banque-islamique-de-developpement",
  "47122": "buyer_gavi",
  "47045": "buyer_fonds-mondial",
  "XM-DAC-41317": "buyer_fonds-vert-pour-le-climat",
  "XI-BRIDGE-6385676864": "buyer_fem-gef-fonds-pour-l-environnement-mondial",
  "XI-IATI-EC_INTPA": "buyer_union-europeenne",
  "XI-IATI-EC_FPI": "buyer_union-europeenne",
  "DE-1": "buyer_giz",
  "FR-3": "buyer_agence-francaise-de-developpement",
};

// USAID publie aussi ses lignes de budget interne (salaires, voyages, frais généraux) et des champs masqués : ce ne sont pas des projets.
const NOT_A_PROJECT = /redacted|pay and benefits|travel and transportation|administration and oversight|miscellaneous goods|communications, utilities|working capital fund/i;

// Certaines sources (Commission européenne, AFD) transmettent des textes où les lettres accentuées sont remplacées par « ¿ ». On répare
// ce qui se devine sans ambiguïté : élision (l¿instabilité), « à » devant un article, tiret entouré d'espaces, é à l'intérieur d'un mot.
export function repairAccents(text: string): string {
  if (!text.includes("¿")) return text;
  return text
    .replace(/\b([ldnsjcmtLDNSJCMT]|[Qq]u|[Jj]usqu|[Ll]orsqu|[Pp]uisqu)¿(?=[aeiouyhéèàâêîôûAEIOUYH])/g, "$1’")
    .replace(/ ¿ (?=(?:la|le|les|l'|l’|un|une|ce|cette|des|du|partir|travers|titre|côté|distance|domicile)\b)/g, " à ")
    .replace(/ ¿ /g, " – ")
    .replace(/(?<=[A-Za-zÀ-ÿ])¿(?=[A-Za-zÀ-ÿ]|[\s).,;:]|$)/g, "é")
    .replace(/¿/g, "");
}

// Secteur CAD (3 premiers chiffres du code) -> secteur AOMakity (09/10/2026, demande de Kevin : une seule liste de
// secteurs dans toute l'app, au lieu de deux vocabulaires qui ne se recoupaient que sur « Santé »/« Autre » — ce
// qui cassait silencieusement la tuile « Pour toi » et le tri par pertinence d'AOM Projets pour tout profil suivant
// un secteur autre que Santé). Correspondance vérifiée sur les vrais titres de projets le 09/10/2026 (pas seulement
// sur le libellé du code CAD) : Eau et assainissement → BTP & Construction (réseaux d'eau, usines de traitement,
// centres d'enfouissement) ; Gouvernance et société civile (152/430, le plus gros bloc) → Administration publique
// & Gouvernance (quasi tout le portefeuille Fonds de consolidation de la paix ONU) ; Économie et emploi → Services
// & Conseil (commerce, PME, entrepreneuriat, études — pas de la banque, malgré le nom du code CAD). Maillon le
// plus faible, assumé faute de mieux : Protection sociale et humanitaire → ONG & Coopération internationale (ce
// bloc mélange en réalité nutrition, repas scolaires, veille sanitaire OMS et politique de l'emploi — aucune case
// AOMakity ne lui va vraiment). Agriculture et Environnement sont fusionnés (AOMakity n'a qu'une case pour les
// deux). « Fournitures & Équipements » et « Services & Conseil » (sauf la case Économie et emploi ci-dessus) ne
// recevront jamais de projet IATI : ce sont des catégories de CE QU'ON ACHÈTE, qui n'existent pas dans une
// taxonomie de financement par thème.
function sectorLabel(group: string): string {
  const g = group.slice(0, 2);
  if (g === "11") return "Éducation & Formation";
  if (g === "12" || g === "13") return "Santé";
  if (g === "14") return "BTP & Construction";
  if (g === "15") return "Administration publique & Gouvernance";
  if (g === "16" || g === "72" || g === "73" || g === "74") return "ONG & Coopération internationale";
  if (g === "21") return "Transport & Logistique";
  if (g === "22") return "Télécoms & Numérique";
  if (g === "23") return "Énergie & Mines";
  if (g === "24" || g === "25" || g === "32" || g === "33") return "Services & Conseil";
  if (g === "31" || g === "41") return "Agriculture & Environnement";
  return "Autre";
}

const STATUS: Record<number, string> = { 1: "planned", 2: "implementation", 3: "completed", 4: "completed", 5: "other" };

// Transactions datées (engagements/décaissements), 08/10/2026 : le Datastore officiel IATI (api.iatistandard.org,
// clé gratuite de Kevin) expose chaque transaction individuellement, contrairement à d-portal qui ne donne qu'un
// instantané (commitment_eur/spend_eur ci-dessus). Sert à construire une vraie courbe d'évolution par projet.
// Code transaction IATI : 2 = engagement (commitment), 3 = décaissement (disbursement).
const DATASTORE_API = "https://api.iatistandard.org/datastore/transaction/select";
const TRANSACTION_ROWS = 1000; // maximum accepté par page, constaté le 08/10/2026 (rows=5000 demandé, 1000 rendus)
const MAX_TRANSACTION_PAGES = 25; // 25 000 au pire ; ~15 000 transactions constatées sur nos bailleurs le 08/10/2026

interface TransactionDoc {
  iati_identifier: string;
  default_currency?: string;
  transaction_value?: number[];
  transaction_description_narrative?: string[];
  transaction_transaction_type_code?: string[];
  transaction_transaction_date_iso_date?: string[];
}

// Abonnement gratuit « Exploratoire » : 500 requêtes/jour, 1/seconde (vérifié le 08/10/2026 sur le tableau de bord
// de Kevin) — largement assez pour une pagination de ~15-25 pages une fois par jour (collectIati() ne tourne déjà
// qu'une fois toutes les ~20h, voir MIN_HOURS_BETWEEN_RUNS). Si la clé manque (pas encore posée), on continue sans
// transactions plutôt que de faire échouer toute la collecte IATI.
async function fetchTransactions(env: Env, refs: string[]): Promise<TransactionDoc[]> {
  if (!env.IATI_DATASTORE_KEY) return [];
  const q = `recipient_country_code:GN AND transaction_transaction_type_code:(2 OR 3) AND reporting_org_ref:(${refs
    .map((r) => JSON.stringify(r))
    .join(" OR ")})`;
  const docs: TransactionDoc[] = [];
  for (let page = 0; page < MAX_TRANSACTION_PAGES; page++) {
    const url = new URL(DATASTORE_API);
    url.searchParams.set("q", q);
    url.searchParams.set("rows", String(TRANSACTION_ROWS));
    url.searchParams.set("start", String(page * TRANSACTION_ROWS));
    url.searchParams.set("wt", "json");
    url.searchParams.set(
      "fl",
      "iati_identifier,default_currency,transaction_value,transaction_description_narrative,transaction_transaction_type_code,transaction_transaction_date_iso_date"
    );
    const response = await fetch(url, { headers: { "Ocp-Apim-Subscription-Key": env.IATI_DATASTORE_KEY } });
    if (!response.ok) throw new Error(`IATI Datastore HTTP ${response.status}`);
    const data = (await response.json()) as { response: { numFound: number; docs: TransactionDoc[] } };
    docs.push(...data.response.docs);
    if (data.response.docs.length === 0 || docs.length >= data.response.numFound) break;
  }
  return docs;
}

const isoDay = (days: number | null | undefined): string | null =>
  typeof days === "number" && days > 0 ? new Date(days * DAY_MS).toISOString().slice(0, 10) : null;

interface Activity {
  aid: string;
  reporting_ref: string;
  title: string | null;
  description: string | null;
  status_code: number | null;
  day_start: number | null;
  day_end: number | null;
  commitment_eur: number | null;
  spend_eur: number | null; // déjà décaissé à ce jour (08/10/2026) : instantané, pas de série datée disponible côté d-portal
}

async function query<T>(params: Record<string, string>): Promise<T[]> {
  const url = `${API}?${new URLSearchParams(params).toString()}`;
  const response = await fetch(url, { headers: { "User-Agent": "AOMakity/1.0 (+https://frontend.makony.workers.dev; contact: kevinkandet05@gmail.com)" } });
  if (!response.ok) throw new Error(`d-portal HTTP ${response.status}`);
  return ((await response.json()) as { rows: T[] }).rows;
}

export async function collectIati(env: Env, source: Source): Promise<void> {
  if (source.last_success_at) {
    const last = Date.parse(`${source.last_success_at.replace(" ", "T")}Z`);
    if (Number.isFinite(last) && Date.now() - last < MIN_HOURS_BETWEEN_RUNS * 3600_000) return;
  }

  const minEnd = Math.floor(Date.now() / DAY_MS) - 180; // pas de projet terminé depuis plus de 6 mois
  const activities = (
    await query<Activity>({
      select: "aid,reporting_ref,title,description,status_code,day_start,day_end,commitment_eur,spend_eur",
      from: "act",
      country_code: "GN",
      day_end_gt: String(minEnd),
      limit: "2000",
    })
  ).filter((a) => PUBLISHERS[a.reporting_ref] && a.title);
  // Un même projet apparaît souvent plusieurs fois chez un organisme (une activité par composante ou par pays) : on garde une fiche par titre,
  // celle au plus gros engagement (à égalité, le plus petit identifiant, pour que le choix reste stable d'un passage à l'autre).
  const best = new Map<string, Activity>();
  for (const a of activities) {
    const title = repairAccents((a.title ?? "").trim());
    if (NOT_A_PROJECT.test(title)) continue;
    const key = `${REF_ALIAS[a.reporting_ref] ?? a.reporting_ref}|${title.toLowerCase()}`;
    const current = best.get(key);
    const better = !current || (a.commitment_eur ?? 0) > (current.commitment_eur ?? 0) || ((a.commitment_eur ?? 0) === (current.commitment_eur ?? 0) && a.aid < current.aid);
    if (better) best.set(key, a);
  }
  activities.splice(0, activities.length, ...best.values());
  if (activities.length === 0) throw new Error("IATI : aucune activité trouvée (API changée ?)");

  // Secteur dominant de chaque activité (somme des parts par grande famille).
  const sectorRows = await query<{ aid: string; sector_group: string; sector_percent: number }>({
    select: "aid,sector_group,sector_percent",
    from: "act,country,sector",
    country_code: "GN",
    day_end_gt: String(minEnd),
    limit: "20000",
  });
  const weights = new Map<string, Map<string, number>>();
  for (const row of sectorRows) {
    const label = sectorLabel(String(row.sector_group));
    const perAid = weights.get(row.aid) ?? new Map<string, number>();
    perAid.set(label, (perAid.get(label) ?? 0) + (Number(row.sector_percent) || 0));
    weights.set(row.aid, perAid);
  }
  const mainSector = (aid: string): string | null => {
    const perAid = weights.get(aid);
    if (!perAid) return null;
    return [...perAid.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  };

  const stmt = env.DB.prepare(
    `INSERT INTO dev_projects (aid, publisher_ref, publisher, title, description, status, start_at, end_at, budget_eur, spend_eur, sector, url, buyer_id, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(aid) DO UPDATE SET publisher = excluded.publisher, title = excluded.title, description = excluded.description,
       status = excluded.status, start_at = excluded.start_at, end_at = excluded.end_at, budget_eur = excluded.budget_eur,
       spend_eur = excluded.spend_eur, sector = excluded.sector, url = excluded.url, buyer_id = excluded.buyer_id, updated_at = datetime('now')`
  );
  const BATCH = 50;
  for (let i = 0; i < activities.length; i += BATCH) {
    await env.DB.batch(
      activities.slice(i, i + BATCH).map((a) =>
        stmt.bind(
          a.aid,
          REF_ALIAS[a.reporting_ref] ?? a.reporting_ref,
          PUBLISHERS[a.reporting_ref],
          repairAccents((a.title ?? "").trim()).slice(0, 300),
          a.description ? repairAccents(a.description.trim()).slice(0, 2000) : null,
          STATUS[a.status_code ?? 0] ?? "other",
          isoDay(a.day_start),
          isoDay(a.day_end),
          a.commitment_eur && a.commitment_eur > 0 ? Math.round(a.commitment_eur) : null,
          // Négatif ou nul = rien dépensé ou donnée absente ; jamais plus que l'engagé (certains publishers déclarent un dépensé
          // légèrement supérieur par écart de change, écrêté pour que la barre reste lisible).
          a.spend_eur && a.spend_eur > 0 ? Math.round(Math.min(a.spend_eur, a.commitment_eur ?? a.spend_eur)) : null,
          mainSector(a.aid),
          `https://d-portal.org/ctrack.html?aid=${encodeURIComponent(a.aid)}#view=act`,
          PUBLISHER_BUYER[a.reporting_ref] ?? null
        )
      )
    );
  }
  // Projets nouveaux ou dont le texte a changé : une traduction française est demandée à enrichment (elle ignore ceux déjà en français).
  const { results: pending } = await env.DB.prepare(`SELECT aid, title, description, translated_hash FROM dev_projects`).all<{ aid: string; title: string; description: string | null; translated_hash: string | null }>();
  const toTranslate: string[] = [];
  for (const p of pending) {
    const data = new TextEncoder().encode(`${p.title}\n${p.description ?? ""}`);
    const digest = await crypto.subtle.digest("SHA-256", data);
    const hash = Array.from(new Uint8Array(digest)).slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
    if (p.translated_hash !== hash) toTranslate.push(p.aid);
  }
  for (let i = 0; i < toTranslate.length; i += 50) {
    await env.ENRICHMENT_QUEUE.sendBatch(toTranslate.slice(i, i + 50).map((aid) => ({ body: { tenderId: aid, pdfKey: "", translateProject: aid } })));
  }

  // Transactions datées (08/10/2026) : seulement pour les projets qu'on garde réellement (pending couvre tous les
  // projets en base, pas que ceux touchés ce passage-ci — un projet sorti de notre fenêtre de 6 mois n'y est plus).
  const knownAids = new Set(pending.map((p) => p.aid));
  const transactions = await fetchTransactions(env, Object.keys(PUBLISHERS));
  const txRows: Array<{ id: string; project_aid: string; type_code: string; date: string; value: number; currency: string | null; description: string | null }> = [];
  for (const doc of transactions) {
    if (!knownAids.has(doc.iati_identifier)) continue;
    const type = doc.transaction_transaction_type_code?.[0];
    const date = doc.transaction_transaction_date_iso_date?.[0]?.slice(0, 10);
    const value = doc.transaction_value?.[0];
    if (!type || !date || typeof value !== "number") continue;
    txRows.push({
      id: `${doc.iati_identifier}|${type}|${date}`,
      project_aid: doc.iati_identifier,
      type_code: type,
      date,
      value,
      currency: doc.default_currency ?? null,
      description: doc.transaction_description_narrative?.[0] ? repairAccents(doc.transaction_description_narrative[0]).slice(0, 200) : null,
    });
  }
  const txStmt = env.DB.prepare(
    `INSERT INTO project_transactions (id, project_aid, type_code, date, value, currency, description)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET value = excluded.value, currency = excluded.currency, description = excluded.description`
  );
  for (let i = 0; i < txRows.length; i += 50) {
    await env.DB.batch(txRows.slice(i, i + 50).map((t) => txStmt.bind(t.id, t.project_aid, t.type_code, t.date, t.value, t.currency, t.description)));
  }

  console.log(
    JSON.stringify({
      level: "info",
      worker: "collector",
      source: source.id,
      message: `IATI : ${activities.length} projets enregistrés, ${toTranslate.length} à traduire, ${txRows.length} transactions (${transactions.length} lues)`,
    })
  );
}
