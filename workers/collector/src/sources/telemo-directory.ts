// Annuaire public des fournisseurs de Telemo (telemo.gov.gn, /um/usr/moveSupplierPublicList.do) : n° d'immatriculation, nom, téléphone, adresse.
// Fonctions pures, testées sur les pages réelles le 03/10/2026 (1 412 lignes en 29 pages de 50).
export interface SupplierRow {
  regNumber: string;
  name: string;
  phone: string | null;
  address: string | null;
}

const ENT: Record<string, string> = { nbsp: " ", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENT[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

export function parseSupplierRows(html: string): SupplierRow[] {
  const rows: SupplierRow[] = [];
  for (const tr of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => text(c[1] ?? ""));
    // N°, N° RCCM / enregistrement, nom, téléphone, adresse
    if (cells.length < 5 || !/^\d+$/.test(cells[0] ?? "")) continue;
    const regNumber = (cells[1] ?? "").replace(/\s+/g, " ").trim();
    const name = (cells[2] ?? "").trim();
    if (!regNumber || !name) continue;
    rows.push({ regNumber, name, phone: cells[3] || null, address: cells[4] || null });
  }
  return rows;
}

// Clé de rapprochement des numéros : « RCCM/GN.TCC.2022.B.09384 » = « GN.TCC.2022.B.09384 ».
export function regKey(regNumber: string): string {
  return regNumber.toUpperCase().replace(/^RCCM[\s/:-]*/, "").replace(/[^A-Z0-9]/g, "");
}

// Clé de nom : sans accents, casse, ponctuation, formes juridiques ni « Guinée ».
export function nameKey(name: string): string {
  return name
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(SARLU|SARL|SAS|SA|ETS|ETABLISSEMENTS?|ENTREPRISE|SOCIETE|STE|GUINEE|GUINEA|LTD|INC|S)\b/g, " ")
    .replace(/[^A-Z0-9]/g, "");
}

// Année d'immatriculation lue dans le numéro (GN.TCC.2022…, GC-KAL/…/2014) ; null si absente ou impossible.
export function registeredYear(regNumber: string): number | null {
  const m = /(?:^|[^0-9])((?:19[89]|20[0-2])\d)(?!\d)/.exec(regNumber);
  const year = m ? Number(m[1]) : null;
  return year && year >= 1980 && year <= new Date().getUTCFullYear() ? year : null;
}

const CITIES: Array<[RegExp, string]> = [
  [/conakry|kaloum|dixinn|matam|ratoma|matoto|kip[eé]|lambanyi|hamdallaye|hamdalaye|nongo|sonfonia|almamya|taouyah|gbessia|cosa/i, "Conakry"],
  [/coyah/i, "Coyah"],
  [/dubr[eé]ka/i, "Dubréka"],
  [/kindia/i, "Kindia"],
  [/kankan/i, "Kankan"],
  [/siguiri/i, "Siguiri"],
  [/lab[eé]/i, "Labé"],
  [/bok[eé]/i, "Boké"],
  [/mamou/i, "Mamou"],
  [/faranah/i, "Faranah"],
  [/n['’]?z[eé]r[eé]kor[eé]/i, "N'Zérékoré"],
  [/fria/i, "Fria"],
];

export function guessCity(address: string | null): string | null {
  if (!address) return null;
  for (const [re, city] of CITIES) if (re.test(address)) return city;
  return null;
}

// Fiche détail d'un fournisseur (/um/usr/moveSupplierDetail.do?tin=<reg_number>) : plus de champs que la liste
// (testé sur une page réelle le 12/10/2026). Volontairement arrêté avant le bloc du représentant légal (nom,
// pièce d'identité, nationalité) et le bloc bancaire, qui suivent "Fournisseur de services de liaison externe" —
// on ne les lit jamais, décision de Kevin (risque de données personnelles).
export interface SupplierDetail {
  nif: string | null;
  legalForm: string | null;
  country: string | null;
  registeredAt: string | null; // AAAA-MM-JJ
  capitalText: string | null;
  employees: number | null;
  postalBox: string | null;
  address: string | null;
  phone: string | null;
  phone2: string | null;
  phone3: string | null;
  fax: string | null;
  email: string | null;
  website: string | null;
}

const STOP_LABEL = /fournisseur de services de liaison externe/i;

const DETAIL_FIELDS: Array<[RegExp, keyof SupplierDetail]> = [
  [/^nif\b/i, "nif"],
  [/pays du si[eè]ge/i, "country"],
  [/date d['’]inscription/i, "registeredAt"],
  [/forme juridique/i, "legalForm"],
  [/capital social/i, "capitalText"],
  [/nombre d['’]employ[eé]s/i, "employees"],
  [/bo[iî]te postale/i, "postalBox"],
  [/^adresse$/i, "address"],
  [/^t[eé]l[eé]phone$/i, "phone"],
  [/^t[eé]l[eé]phone\s*2$/i, "phone2"],
  [/^t[eé]l[eé]phone\s*3$/i, "phone3"],
  [/^fax$/i, "fax"],
  [/^e-?mail$/i, "email"],
  [/^site\s*web$/i, "website"],
];

function toIsoDate(fr: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fr.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

export function parseSupplierDetail(html: string): SupplierDetail {
  const out: SupplierDetail = {
    nif: null, legalForm: null, country: null, registeredAt: null, capitalText: null, employees: null,
    postalBox: null, address: null, phone: null, phone2: null, phone3: null, fax: null, email: null, website: null,
  };
  for (const tr of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = [...tr.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => text(c[1] ?? "")).filter(Boolean);
    if (cells.length < 2) continue;
    const label = cells[0] ?? "";
    const value = cells[1] ?? "";
    if (STOP_LABEL.test(label)) break; // on arrête avant le bloc représentant légal / banque
    const field = DETAIL_FIELDS.find(([re]) => re.test(label.trim()));
    if (!field || !value) continue;
    const key = field[1];
    if (key === "registeredAt") out.registeredAt = toIsoDate(value);
    else if (key === "employees") out.employees = /^\d+$/.test(value) ? Number(value) : null;
    else (out[key] as string | null) = value;
  }
  return out;
}
