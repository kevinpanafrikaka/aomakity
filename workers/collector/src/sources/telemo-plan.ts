// Lecture des pages publiques de Telemo (telemo.gov.gn) : liste des plans de passation et détail d'un plan. Fonctions pures, testables sans réseau.

export interface PlanAuthority {
  fiscYr: string;
  peCd: string;
}

export interface PlanRow {
  reference: string;
  type: string | null;
  object: string;
  method: string | null;
  deadline: string | null; // AAAA-MM-JJ
  award: string | null;
  sign: string | null;
  start: string | null;
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " ", "&rsquo;": "’", "&lsquo;": "‘", "&eacute;": "é", "&egrave;": "è" };

export function decode(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&[a-z]+;|&#39;/gi, (e) => ENTITIES[e.toLowerCase()] ?? e);
}

function cleanText(html: string): string {
  return decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

// « 15/08/2026 » -> « 2026-08-15 » ; null si absent ou invalide.
export function isoDate(text: string | undefined): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((text ?? "").trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  const date = new Date(`${y}-${mo}-${d}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.getUTCMonth() + 1 !== Number(mo)) return null;
  return `${y}-${mo}-${d}`;
}

// Les autorités ayant publié un plan : un lien fn_ViewProcurementPlanAll('2026','015ANRU') par ligne de la liste.
export function parseAuthorities(html: string): PlanAuthority[] {
  const seen = new Map<string, PlanAuthority>();
  for (const m of html.matchAll(/fn_ViewProcurementPlanAll\('(\d{4})','([^']+)'\)/g)) {
    const key = `${m[1]}|${m[2]}`;
    if (!seen.has(key)) seen.set(key, { fiscYr: m[1] as string, peCd: m[2] as string });
  }
  return [...seen.values()];
}

export function parseAuthorityName(html: string): string | null {
  const m = /Autorité contractante\s*:\s*([^<\r\n]+)/.exec(html);
  const name = m ? decode(m[1] as string).replace(/\s+/g, " ").trim() : "";
  return name || null;
}

// Types Telemo -> types d'AOMakity.
const TYPES: Record<string, string> = {
  fournitures: "Fournitures",
  travaux: "Travaux",
  "services courants": "Services",
  "prestations intellectuelles": "Consultance",
};

export function parsePlanRows(html: string): PlanRow[] {
  const clean = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, "");
  const rows: PlanRow[] = [];
  for (const tr of clean.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...(tr[1] as string).matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => cleanText(c[1] as string));
    const ref = cells[0];
    if (cells.length !== 8 || !ref || !/^P\d{4,}\//.test(ref)) continue;
    const object = cells[2] as string;
    if (!object) continue;
    rows.push({
      reference: ref,
      type: TYPES[(cells[1] as string).toLowerCase()] ?? null,
      object,
      method: cells[3] || null,
      deadline: isoDate(cells[4]),
      award: isoDate(cells[5]),
      sign: isoDate(cells[6]),
      start: isoDate(cells[7]),
    });
  }
  return rows;
}

// Secteur déduit de l'intitulé par mots-clés (pas d'IA : 3 600 lignes). null quand rien ne ressort : mieux vaut pas de secteur qu'un faux.
const RULES: Array<[string, RegExp]> = [
  ["Services & Conseil", /\b(etude|consultant|consultance|assistance technique|supervision|controle et surveillance|evaluation|audit|conseil|recrutement)/],
  ["Éducation & Formation", /\b(formation|ecole|scolaire|educat|manuel|enseign|universit|alphabet|atelier de renforcement)/],
  ["BTP & Construction", /\b(travaux|construction|rehabilitation|renovation|route|batiment|pont\b|forage|assainissement|voirie|genie civil|amenagement|bitume|terrassement)/],
  ["Santé", /\b(medic|pharma|sante|hopital|sanitaire|vaccin|reactif|laborat|chirurg|dentaire|hygiene)/],
  ["Énergie & Mines", /\b(energie|electri|solaire|minier|mine\b|mines\b|groupe electrogene|carburant|hydro|lubrifiant|transformateur)/],
  ["Télécoms & Numérique", /\b(informatique|ordinateur|logiciel|reseau|numerique|telecom|internet|serveur|imprimante|systeme d.information|site web|photocopieur|onduleur|scanner)/],
  ["Transport & Logistique", /\b(vehicule|transport|bus\b|camion|moto|pick.?up|4x4|logistique|fret|maritime|navire|aerien|pneu|vedette)/],
  ["Agriculture & Environnement", /\b(agricol|semence|engrais|peche|elevage|environnement|foret|riz\b|irrigation|tracteur|vivrier)/],
  ["Finance & Banque", /\b(assurance|bancaire|comptab|financier)/],
  ["Administration publique & Gouvernance", /\b(gouvernance|election|justice|securite|statistique|recensement|legislat|protocole|uniforme)/],
  ["Fournitures & Équipements", /\b(fourniture|acquisition|achat|materiel|mobilier|equipement|bureau|consommable|papeterie|imprime|cartouche|climatiseur)/],
];

export function guessSector(title: string): string | null {
  const t = title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  for (const [sector, re] of RULES) if (re.test(t)) return sector;
  return null;
}

export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

// Clé de comparaison pour rapprocher un nom d'autorité d'un alias existant (casse, accents, apostrophes et espaces ignorés).
export function aliasKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’'`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function initialsOf(name: string): string {
  const acronym = /\(([A-Z]{2,8})\)\s*$/.exec(name);
  if (acronym) return (acronym[1] as string).slice(0, 4);
  const words = name.replace(/\(.*?\)/g, "").split(/[\s'’-]+/).filter((w) => w.length > 2 && !/^(des|les|de|du|la|le|et|aux|pour|en)$/i.test(w));
  return words.slice(0, 3).map((w) => (w[0] as string).toUpperCase()).join("") || name.slice(0, 2).toUpperCase();
}
