import type { EnrichmentQueueMessage, Env } from "./types";
import { guessSector } from "./plan-sector";
import { ensureFirm } from "./firm-name";
import { callAiGateway, extractPdfText, normalizeDeadline } from "./ai-gateway-client";

// Exploitation des avis écartés (30/09/2026, migration 023) :
//   attribution  -> table awards (qui a gagné, montant) + l'AO d'origine, s'il est retrouvé, passe en 'closed' ;
//   rectificatif -> table tender_updates ; report/prorogation avec nouvelle date -> deadline_at de l'AO d'origine mis à jour,
//                   annulation -> AO d'origine passe en 'cancelled' ;
//   plan         -> table planned_procurements (marchés prévus par l'acheteur).
// Tout ce qui n'est pas retrouvé dans le texte est mis à null : jamais d'invention.

const MIN_TEXT_LENGTH = 200;
const SECTORS = [
  "BTP & Construction",
  "Fournitures & Équipements",
  "Services & Conseil",
  "Santé",
  "Éducation & Formation",
  "Agriculture & Environnement",
  "Énergie & Mines",
  "Transport & Logistique",
  "Télécoms & Numérique",
  "Finance & Banque",
  "Administration publique & Gouvernance",
  "ONG & Coopération internationale",
  "Autre",
];
const PROCUREMENT_TYPES = ["Fournitures", "Travaux", "Services", "Consultance"];
const MAX_PLAN_ITEMS = 30;

interface NoticeRow {
  title: string;
  description: string | null;
  buyer: string | null;
  published_at: string | null;
  notice_type: string;
  reference: string | null;
  status: string;
}

function parseJson(text: string): Record<string, unknown> {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error(`Réponse IA sans objet JSON : ${text.slice(0, 120)}`);
  try {
    return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    throw new Error(`Réponse IA : JSON invalide ou tronqué : ${text.slice(0, 120)}`);
  }
}

function str(value: unknown, max = 300): string | null {
  if (typeof value !== "string") return null;
  const v = value.replace(/\s+/g, " ").trim();
  if (!v || /^(null|non pr[ée]cis[ée]e?|n\/a|inconnu)$/i.test(v) || /\[.*\]/.test(v)) return null;
  // Morceaux de consigne recopiés par le modèle (« n'invente rien »), ou mention générique sans organisme précis.
  if (/invente|organisation qui|ou null|pays membres de la bid/i.test(v)) return null;
  return v.slice(0, max);
}

function int(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/[\s ]/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 && n < 1e15 ? Math.round(n) : null;
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Un montant rendu par l'IA n'est gardé que si ses chiffres figurent tels quels dans le texte (espaces, points et virgules
// ignorés) : contrôle du 30/09/2026 sur les vrais PDF, l'IA avait inversé deux chiffres (10 383 440 572 -> 10 383 404 572)
// et confondu 120 631 USD avec 6 120 631 GNF. Mieux vaut pas de montant qu'un montant faux.
function amountInText(amount: number | null, sourceText: string): number | null {
  if (!amount) return null;
  const digits = sourceText.replace(/[\s\u00a0.,']/g, "");
  return digits.includes(String(amount)) ? amount : null;
}

// Un nom rendu par l'IA doit apparaître dans le texte source, sinon on le rejette (anti-invention).
function appearsIn(value: string | null, sourceText: string): string | null {
  if (!value) return null;
  return fold(sourceText).includes(fold(value)) ? value : null;
}

const STOP = new Set(["de", "du", "des", "la", "le", "les", "et", "en", "au", "aux", "pour", "d", "l", "a", "un", "une", "avis", "appel", "offres", "offre", "national", "marche", "marches", "lot", "dans", "sur", "fourniture", "fournitures", "livraison", "installation", "acquisition", "travaux", "services", "service", "prestation", "prestations", "equipements", "equipement", "materiel", "materiels", "realisation", "mise", "place", "projet", "definitive", "provisoire", "attribution", "ouvert", "relatif", "lots", "distingues"]);
const tokens = (s: string) => new Set(fold(s).split(" ").filter((t) => t.length > 2 && !STOP.has(t)));

// Retrouve l'AO d'origine d'un avis : d'abord par numéro de référence, sinon par recouvrement des mots de l'objet
// (au moins 60 % des mots distinctifs de l'objet dans le titre, et au moins 3 mots communs ; les mots génériques comme fourniture ou travaux ne comptent pas). Renvoie null si rien de sûr.
async function findOriginalTender(env: Env, objectText: string | null, reference: string | null, buyer: string | null, noticeId: string): Promise<string | null> {
  const ids = await findOriginalTenders(env, objectText, reference, buyer, noticeId);
  return ids.length === 1 ? ids[0]! : null;
}

// Même recherche, mais renvoie plusieurs identifiants quand un même avis existe en plusieurs exemplaires (22/10/2026) :
// l'AMI « Assistant Technique – SPI » est publié par l'ARMP, JAO Guinée et la DGCMP sous des titres différents, et le dédoublonnage
// ne les relie pas toujours (dates limites différentes avant l'addendum). Un addendum doit alors mettre à jour tous les exemplaires.
// Plusieurs candidats ne sont gardés que s'ils sont des exemplaires du même avis (mots distinctifs du titre à 60 % communs
// entre eux) ; deux marchés différents au même objet restent ambigus (liste vide).
async function findOriginalTenders(env: Env, objectText: string | null, reference: string | null, buyer: string | null, noticeId: string): Promise<string[]> {
  const { results } = await env.DB.prepare(
    `SELECT id, title, reference, buyer FROM tenders WHERE notice_type = 'opportunity' AND id <> ?`
  )
    .bind(noticeId)
    .all<{ id: string; title: string; reference: string | null; buyer: string | null }>();

  if (reference && reference.length >= 5) {
    const ref = fold(reference).replace(/ /g, "");
    // Un numéro de référence seul ne suffit pas (contrôle du 30/09/2026 : un numéro commun à deux marchés différents a fermé
    // le mauvais appel d'offres) : il faut aussi au moins un mot distinctif de l'objet dans le titre.
    const objWords = tokens(objectText ?? "");
    const byRef = results.filter((r) => {
      if (!fold(`${r.title} ${r.reference ?? ""}`).replace(/ /g, "").includes(ref)) return false;
      const t = tokens(r.title);
      for (const w of objWords) if (t.has(w)) return true;
      return false;
    });
    if (byRef.length === 1) return [byRef[0]!.id];
  }
  if (!objectText) return [];
  const obj = tokens(objectText);
  if (obj.size < 3) return [];
  const scored: Array<{ id: string; score: number; title: Set<string> }> = [];
  for (const r of results) {
    const t = tokens(`${r.title} ${r.buyer ?? ""}`);
    let common = 0;
    for (const w of obj) if (t.has(w)) common++;
    const score = common / obj.size;
    if (common >= 3 && score >= 0.6) scored.push({ id: r.id, score, title: tokens(r.title) });
  }
  if (scored.length === 0) return [];
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0]!;
  // Les candidats presque aussi bons que le meilleur : un seul = rattaché ; plusieurs = rattachés seulement si ce sont des exemplaires du même avis.
  const close = scored.filter((c) => best.score - c.score < 0.15);
  if (close.length === 1) {
    // Ambiguïté avec un candidat nettement moins bon : le meilleur reste retenu (comportement d'origine).
    return [best.id];
  }
  const sameNotice = (a: Set<string>, b: Set<string>) => {
    let common = 0;
    for (const w of a) if (b.has(w)) common++;
    return common / Math.max(1, Math.min(a.size, b.size)) >= 0.6;
  };
  return close.every((c) => sameNotice(best.title, c.title)) ? close.map((c) => c.id) : [];
}

async function ask(env: Env, prompt: string): Promise<Record<string, unknown>> {
  const data = await callAiGateway<{ text: string }>(env, "generate", { prompt, caller: "enrichment" });
  return parseJson(data.text);
}

interface LotAward {
  lot: string;
  winner: string;
  amount: number;
  currency: string;
}

// Attribution multi-lots (06/10/2026) : la DGCMP regroupe parfois dans un même PDF plusieurs lettres de
// notification identiques, chacune adressée à une entreprise différente pour un lot différent du même marché
// (ex. src_dgcmp_14860 : onze lettres, onze gagnants). Règle déterministe plutôt qu'un appel IA supplémentaire :
// le modèle de lettre de la DGCMP est fixe (« l'Entreprise <nom> ... déclarée adjudicataire/attributaire ... LOT
// <n> ... (<montant> <devise>) »), donc une regex est plus fiable qu'une extraction IA sur un texte de plusieurs
// milliers de caractères, et ne coûte rien. N'active le chemin multi-lots que si au moins 2 lots distincts sont
// trouvés — un avis à un seul gagnant (l'immense majorité) passe par le chemin IA habituel, inchangé.
function extractLotAwards(text: string): LotAward[] {
  const re =
    /entre\w*ise\.?\s+([^\n]{2,80})[\s\S]{0,900}?(?:adjudicataire|attributaire)[\s\S]{0,300}?lot\s*n?°?\s*(\d+)\s*:?[\s\S]{0,900}?\(\s*([\d][\d\s]{2,}\d)\s*(gnf|eur|usd|fcfa)/gi;
  const byLot = new Map<string, LotAward>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const winner = (m[1] ?? "").replace(/^[lI]['’]\s*/, "").replace(/[\s.,)-]+$/, "").trim();
    const lot = m[2]!;
    const amount = Number((m[3] ?? "").replace(/\s+/g, ""));
    if (winner.length < 2 || !Number.isFinite(amount) || amount <= 0) continue;
    // Un même lot ne doit apparaître qu'une fois ; en cas de répétition OCR, on garde la première lecture.
    if (!byLot.has(lot)) byLot.set(lot, { lot, winner, amount, currency: m[4]!.toUpperCase() });
  }
  return [...byLot.values()];
}

// Deuxième modèle d'avis multi-lots (06/10/2026) : un tableau unique « Soumissionnaire retenu » (nom, n° du lot,
// prix), suivi d'un tableau « Soumissionnaire dont l'offre a été rejetée » qui reprend exactement la même forme
// (nom, n° du lot, prix) pour les perdants — la coupure au second tableau est indispensable, sinon un
// soumissionnaire écarté serait pris pour un gagnant. L'OCR dégrade ce tableau au-delà d'une dizaine de lignes
// (colonnes qui se mélangent), donc le rendement est partiel : seules les lignes encore lisibles ressortent,
// jamais une ligne douteuse (toute capture contenant un chiffre ou le mot « lot » est rejetée : signe que
// l'alignement des colonnes a sauté).
function extractLotTableAwards(text: string): LotAward[] {
  const start = /soumissionnaire\s+retenu/i.exec(text);
  if (!start) return [];
  const rest = text.slice(start.index);
  const endMatch = /soumissionnaires?\s+dont\s+l['’]offre|offres?\s+(?:a|ont)\s+(?:ete|été)\s+rejet/i.exec(rest);
  const section = endMatch ? rest.slice(0, endMatch.index) : rest;
  const re = /([a-zà-ÿ][\w .,'’()/-]{1,60}?)\s*lot\s*n?°?\s*(\d+)\s*[|\s]{1,5}([\d](?:[\d\s]{0,13})\d)/gi;
  const byLot = new Map<string, LotAward>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(section))) {
    const winner = (m[1] ?? "").replace(/^(nom du|le|la|les|n[°o]\s*\d*)\s*/i, "").trim();
    const lot = m[2]!;
    const amount = Number((m[3] ?? "").replace(/\s+/g, ""));
    if (winner.length < 3 || /\d/.test(winner) || /\blot\b/i.test(winner)) continue;
    if (!Number.isFinite(amount) || amount <= 0) continue;
    if (!byLot.has(lot)) byLot.set(lot, { lot, winner, amount, currency: "GNF" });
  }
  return [...byLot.values()];
}

// Troisième modèle d'avis multi-lots (06/10/2026) : un PV où chaque lot a sa propre phrase « Nom et adresse de
// l'attributaire provisoire du lot N : <nom>, ... Montant de l'offre retenue : (<montant> GNF/TTC) » — le plus
// propre des trois modèles (texte natif du PDF, pas de table scannée), donc le plus fiable. Le mot « attributaire »
// est repéré par son seul préfixe (l'at\w*) plutôt qu'un suffixe fixe : l'OCR le déforme trop (« attrilbutaire »,
// « atiributaire », « attriloutaire » — vu en pratique, le « b » disparaît parfois complètement, donc exiger
// « ...butaire » en dur manque certains lots d'un même avis par ailleurs lisible). Tolère aussi un « O » (lettre)
// à la place d'un « 0 » dans le montant, autre confusion OCR fréquente sur ces PV (06/10/2026, audit DGCMP).
function extractLotProvisoireAwards(text: string): LotAward[] {
  const re =
    /l['’]at\w*\s+provisoire\s+du\s+l[o0]t\s*(\d+)\s*:\s*([^,\n]{2,80})[\s\S]{0,300}?montant\s+de\s+l['’]offre\s+retenue?\s*:?\s*\(\s*([\dO][\dO\s]{2,}[\dO])/gi;
  const byLot = new Map<string, LotAward>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const lot = m[1]!;
    const winner = (m[2] ?? "").trim();
    const amount = Number((m[3] ?? "").replace(/O/g, "0").replace(/\s+/g, ""));
    if (winner.length < 2 || /\d/.test(winner) || !Number.isFinite(amount) || amount <= 0) continue;
    if (!byLot.has(lot)) byLot.set(lot, { lot, winner, amount, currency: "GNF" });
  }
  return [...byLot.values()];
}

// Quatrième modèle d'avis multi-lots (06/10/2026, src_dgcmp_12268, FADES terrains de sports 16 lots) : le corps du
// PV lui-même, texte natif (pas de table scannée) : « Lot N : à l'entreprise <nom> pour un montant toutes taxes
// comprises de ... francs guinéens (<montant> GNF/TTC) pour un délai d'exécution de ... ». Le rejet du filtre
// winner ne regarde que 2 chiffres consécutifs et plus : un vrai nom d'entreprise peut commencer par un chiffre
// (ex. « 2S CORPORATION VISION SARL »), seule une suite de chiffres (fragment de tableau mal découpé) est rejetée.
function extractLotAEntrepriseAwards(text: string): LotAward[] {
  const re =
    /lot\s*(\d+)\s*:\s*[àa]\s*l['’]entre\w*ise\s+([^\n,]{2,80}?)\s+pour[\s\S]{0,250}?\(\s*([\d][\d\s]{2,13}\d)\s*gnf/gi;
  const byLot = new Map<string, LotAward>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const lot = m[1]!;
    const winner = (m[2] ?? "").trim();
    const amount = Number((m[3] ?? "").replace(/\s+/g, ""));
    if (winner.length < 2 || /\d{2,}/.test(winner) || !Number.isFinite(amount) || amount <= 0) continue;
    if (!byLot.has(lot)) byLot.set(lot, { lot, winner, amount, currency: "GNF" });
  }
  return [...byLot.values()];
}

// Numéro officiel de l'appel d'offres (06/10/2026) : les 4 règles multi-lots sont purement par expression régulière
// (pas d'appel IA) donc, contrairement au chemin à un seul gagnant, elles ne renseignaient ni « reference » ni
// « sector » sur les lots qu'elles écrivent. Les PV DGCMP commencent presque tous par « Numéro de l'Appel d'Offres :
// N°... » — à récupérer sans IA, comme le secteur (mots-clés du titre, `guessSector`, déjà utilisé pour les plans).
function extractOfficialReference(text: string): string | null {
  const m = /num[ée]ro\s+de\s+l['’]?\s*appel\s+d['’]?\s*offres?\s*:?\s*([^\n]{3,80})/i.exec(text);
  if (!m) return null;
  const ref = (m[1] ?? "").trim().replace(/[.,;]+$/, "");
  return ref.length >= 3 ? ref.slice(0, 120) : null;
}

async function handleMultiLotAttribution(env: Env, id: string, lots: LotAward[], text: string, row: NoticeRow): Promise<void> {
  const original = await findOriginalTender(env, row.title, row.reference, row.buyer, id);
  const reference = extractOfficialReference(text);
  const sector = guessSector(row.title);
  for (const lot of lots) {
    const winner = appearsIn(lot.winner, text);
    if (!winner) continue;
    await env.DB.prepare(
      `INSERT OR REPLACE INTO awards (notice_id, lot_label, tender_id, buyer, object, winner, amount, currency, provisional, reference, sector)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, `Lot ${lot.lot}`, original, row.buyer, `${row.title} — Lot ${lot.lot}`, winner, lot.amount, lot.currency, /provisoire/i.test(text) ? 1 : 0, reference, sector)
      .run();
    const firmId = await ensureFirm(env.DB, winner);
    await env.DB.prepare(`UPDATE awards SET firm_id = ? WHERE notice_id = ? AND lot_label = ?`).bind(firmId, id, `Lot ${lot.lot}`).run();
  }
  if (original) await env.DB.prepare(`UPDATE tenders SET status = 'closed' WHERE id = ? AND status = 'active'`).bind(original).run();
}

async function handleAttribution(env: Env, id: string, text: string, row: NoticeRow): Promise<void> {
  const letterLots = extractLotAwards(text);
  const provisoireLots = letterLots.length >= 2 ? letterLots : extractLotProvisoireAwards(text);
  const aEntrepriseLots = provisoireLots.length >= 2 ? provisoireLots : extractLotAEntrepriseAwards(text);
  const lots = aEntrepriseLots.length >= 2 ? aEntrepriseLots : extractLotTableAwards(text);
  if (lots.length >= 2) {
    await handleMultiLotAttribution(env, id, lots, text, row);
    return;
  }
  const parsed = await ask(
    env,
    `Voici un avis d'attribution de marché (ou procès-verbal d'attribution) publié en Guinée.
"""
${text.slice(0, 9000)}
"""
Extrais uniquement ce qui est écrit dans le texte. Si une information n'y figure pas, mets null : n'invente rien. Recopie le montant chiffre par chiffre, tel qu'il est écrit.
ATTENTION : si le texte liste plusieurs soumissionnaires (tableau de classement, offres évaluées, « non retenu », « rejeté », « écarté »), "winner" est UNIQUEMENT celui désigné comme attributaire, adjudicataire, retenu ou « attribué à ». Un soumissionnaire classé 2e, non retenu ou écarté n'est jamais le gagnant. Si le gagnant n'est pas clairement désigné, mets null. Le montant est celui du contrat du gagnant, pas celui d'un autre soumissionnaire.
Réponds UNIQUEMENT avec un objet JSON valide :
{"object": "objet du marché en une phrase", "buyer": "organisation qui a lancé le marché ou null", "winner": "entreprise attributaire (nom exact) ou null", "amount": nombre entier du montant attribué (sans espace) ou null, "currency": "GNF | EUR | USD | autre ou null", "reference": "numéro de l'appel d'offres ou null", "date": "AAAA-MM-JJ ou null", "provisional": true si l'attribution est provisoire sinon false, "sector": "${SECTORS.join(" | ")}"}`
  );
  const object = str(parsed.object, 400) ?? row.title;
  const winner = appearsIn(str(parsed.winner, 200), text);
  const buyer = str(parsed.buyer, 200) ?? row.buyer;
  const reference = str(parsed.reference, 120);
  const awardedAt = normalizeDeadline(parsed.date);
  const sector = typeof parsed.sector === "string" && SECTORS.includes(parsed.sector) ? parsed.sector : null;
  const original = await findOriginalTender(env, object, reference, buyer, id);

  await env.DB.prepare(
    `INSERT OR REPLACE INTO awards (notice_id, tender_id, buyer, object, winner, amount, currency, reference, awarded_at, provisional, sector)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, original, buyer, object, winner, winner ? amountInText(int(parsed.amount), text) : null, str(parsed.currency, 10), reference, awardedAt, parsed.provisional === true ? 1 : 0, sector)
    .run();

  // Fiche entreprise (brouillon, à valider par Kevin) rattachée au gagnant.
  if (winner) {
    const firmId = await ensureFirm(env.DB, winner);
    await env.DB.prepare(`UPDATE awards SET firm_id = ? WHERE notice_id = ?`).bind(firmId, id).run();
  }

  // L'AO d'origine est terminé : on le retire des appels d'offres ouverts (réversible : remettre 'active').
  if (original) await env.DB.prepare(`UPDATE tenders SET status = 'closed' WHERE id = ? AND status = 'active'`).bind(original).run();
}

async function handleRectificatif(env: Env, id: string, text: string, row: NoticeRow): Promise<void> {
  const parsed = await ask(
    env,
    `Voici un avis modifiant un appel d'offres déjà publié en Guinée (report, prorogation, annulation, rectificatif).
"""
${text.slice(0, 7000)}
"""
Date de publication de cet avis : ${row.published_at?.slice(0, 10) ?? "inconnue"}.
Extrais uniquement ce qui est écrit dans le texte, sinon null.
Réponds UNIQUEMENT avec un objet JSON valide :
{"action": "report | prorogation | annulation | autre", "object": "objet de l'appel d'offres concerné en une phrase", "buyer": "organisation ou null", "reference": "numéro de l'appel d'offres concerné ou null", "new_deadline": "nouvelle date limite de dépôt des offres, AAAA-MM-JJ, ou null (pas la date d'ouverture des plis)"}`
  );
  const action = typeof parsed.action === "string" && ["report", "prorogation", "annulation"].includes(parsed.action) ? parsed.action : "autre";
  const originals = await findOriginalTenders(env, str(parsed.object, 400) ?? row.title, str(parsed.reference, 120), str(parsed.buyer, 200) ?? row.buyer, id);
  const original = originals[0] ?? null;
  let newDeadline = normalizeDeadline(parsed.new_deadline);
  if (newDeadline && row.published_at && newDeadline <= row.published_at.slice(0, 10)) newDeadline = null;

  let applied = 0;
  for (const target of originals) {
    if ((action === "report" || action === "prorogation") && newDeadline) {
      await env.DB.prepare(`UPDATE tenders SET deadline_at = ? WHERE id = ?`).bind(newDeadline, target).run();
      applied = 1;
    } else if (action === "annulation") {
      await env.DB.prepare(`UPDATE tenders SET status = 'cancelled' WHERE id = ? AND status = 'active'`).bind(target).run();
      applied = 1;
    }
  }
  await env.DB.prepare(
    `INSERT OR REPLACE INTO tender_updates (notice_id, tender_id, action, new_deadline, applied) VALUES (?, ?, ?, ?, ?)`
  )
    .bind(id, original, action, newDeadline, applied)
    .run();
}

async function handlePlan(env: Env, id: string, text: string, row: NoticeRow): Promise<void> {
  const parsed = await ask(
    env,
    `Voici un plan de passation de marchés (liste des achats prévus par une organisation) en Guinée.
"""
${text.slice(0, 14000)}
"""
Liste au plus ${MAX_PLAN_ITEMS} marchés prévus, les plus importants d'abord. Extrais uniquement ce qui est écrit, sinon null.
Réponds UNIQUEMENT avec un objet JSON valide :
{"buyer": "organisation qui achète ou null", "items": [{"object": "objet du marché, court", "type": "${PROCUREMENT_TYPES.join(" | ")} ou null", "sector": "${SECTORS.join(" | ")}", "period": "période prévue (ex: 2e trimestre 2026, mars 2026) ou null", "amount": nombre entier estimé en GNF ou null}]}`
  );
  const buyer = str(parsed.buyer, 200) ?? row.buyer;
  const items = Array.isArray(parsed.items) ? parsed.items.slice(0, MAX_PLAN_ITEMS) : [];
  const statements = [env.DB.prepare(`DELETE FROM planned_procurements WHERE notice_id = ?`).bind(id)];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const object = str(item.object, 300);
    if (!object) continue;
    statements.push(
      env.DB.prepare(
        `INSERT INTO planned_procurements (notice_id, buyer, object, procurement_type, sector, planned_period, estimated_amount) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id,
        buyer,
        object,
        typeof item.type === "string" && PROCUREMENT_TYPES.includes(item.type) ? item.type : null,
        typeof item.sector === "string" && SECTORS.includes(item.sector) ? item.sector : null,
        str(item.period, 60),
        int(item.amount)
      )
    );
  }
  await env.DB.batch(statements);
}

interface OcrPlanRow {
  number: string | null;
  object: string;
  amount: number | null;
  method: string | null;
  deadline: string | null;
  category: string | null;
}

const MONTH_NAMES = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

// Plan de passation lu EN ENTIER par le conteneur (01/10/2026) : la plupart des « PDF » de plans publiés par l'ARMP sont des classeurs Excel
// (6 sur 9 en .xlsx, 2 en .xls) que l'IA ne lisait qu'en partie (1 à 9 lignes par plan). Le conteneur lit toutes les lignes sans IA ;
// renvoie false si rien n'est lisible (l'ancien chemin par l'IA prend alors le relais).
async function planFromContainer(env: Env, id: string, pdfKey: string, fallbackBuyer: string | null): Promise<boolean> {
  let data: { ok: boolean; authority: string | null; rows: OcrPlanRow[] } | null = null;
  try {
    const response = await env.OCR.fetch("https://ocr/plan-rows", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pdfKey }),
    });
    if (response.ok) data = await response.json();
  } catch {
    data = null;
  }
  if (!data?.ok || data.rows.length === 0) return false;

  const buyer = str((data.authority ?? "").replace(/\s+/g, " "), 200) ?? fallbackBuyer;
  const alias = buyer ? await env.DB.prepare(`SELECT buyer_id FROM buyer_aliases WHERE lower(alias) = lower(?)`).bind(buyer).first<{ buyer_id: string }>() : null;
  const statements = [env.DB.prepare(`DELETE FROM planned_procurements WHERE notice_id = ?`).bind(id)];
  data.rows.forEach((item, index) => {
    const object = str(item.object, 300);
    if (!object) return;
    const period = item.deadline ? `${MONTH_NAMES[Number(item.deadline.slice(5, 7)) - 1]} ${item.deadline.slice(0, 4)}` : null;
    statements.push(
      env.DB.prepare(
        `INSERT INTO planned_procurements (notice_id, buyer, object, procurement_type, sector, planned_period, estimated_amount, source_id, external_ref, method, deadline_at, buyer_id, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'src_armp', ?, ?, ?, ?, datetime('now'))`
      ).bind(id, buyer, object, item.category, guessSector(object), period, item.amount, `${id}:${index + 1}`, str(item.method, 80), item.deadline, alias?.buyer_id ?? null)
    );
  });
  for (let i = 0; i < statements.length; i += 50) await env.DB.batch(statements.slice(i, i + 50));
  return true;
}

export async function processNotice(env: Env, message: EnrichmentQueueMessage): Promise<void> {
  const row = await env.DB.prepare(
    `SELECT title, description, buyer, published_at, notice_type, reference, status FROM tenders WHERE id = ?`
  )
    .bind(message.tenderId)
    .first<NoticeRow>();
  if (!row || row.notice_type === "opportunity") return;

  // Plan de passation : lecture complète par le conteneur (Excel ou PDF à tableaux), sans IA ni limite de lignes.
  if (row.notice_type === "plan" && message.pdfKey && (await planFromContainer(env, message.tenderId, message.pdfKey, row.buyer))) {
    await env.DB.prepare(`UPDATE tenders SET notice_processed = 1 WHERE id = ?`).bind(message.tenderId).run();
    return;
  }

  let text = message.ocrText ?? "";
  if (!text && message.pdfKey) {
    try {
      text = await extractPdfText(env, message.pdfKey);
    } catch {
      text = "";
    }
    if (text.trim().length < MIN_TEXT_LENGTH) {
      // PDF scanné : l'OCR renverra le même message avec ocrText (le drapeau noticeOnly est conservé).
      await env.OCR_QUEUE.send(message);
      return;
    }
  }
  // Sans PDF (ou OCR vide), on se contente du titre et de la description.
  text = `${row.title}\n${row.description ?? ""}\n${text}`;

  // Texte lu conservé (06/10/2026) : sans ça, un avis DGCMP relu par le relais mais sans gagnant trouvable
  // gardait source_text vide et restait indéfiniment éligible à /_relay/dgcmp-backfill-list, qui le renvoyait
  // sans fin au téléphone de Kevin au lieu de laisser les avis plus anciens être atteints.
  await env.DB.prepare(`UPDATE tenders SET source_text = ? WHERE id = ?`).bind(text.slice(0, 100000), message.tenderId).run();

  if (row.notice_type === "attribution") await handleAttribution(env, message.tenderId, text, row);
  else if (row.notice_type === "rectificatif") await handleRectificatif(env, message.tenderId, text, row);
  else if (row.notice_type === "plan") await handlePlan(env, message.tenderId, text, row);

  await env.DB.prepare(`UPDATE tenders SET notice_processed = 1 WHERE id = ?`).bind(message.tenderId).run();
}

// Nature d'un avis d'après son texte (30/09/2026) : certains avis ARMP ont un titre neutre (« MUHAT - TRAVAUX DE CONSTRUCTION »)
// mais sont en réalité une notification d'attribution ou une liste restreinte. Seuls les 800 premiers caractères comptent (en-tête
// de l'avis) : les conditions d'un vrai appel d'offres parlent aussi d'« attribution » plus loin dans le texte.
export function noticeKindFromText(text: string): "attribution" | "plan" | "rectificatif" | null {
  const head = fold(text.slice(0, 800).replace(/[’`]/g, "'"));
  // Addendum / avis de prorogation (22/10/2026) : le titre est souvent celui de l'avis d'origine (« Appel d'offres : Recrutement… »),
  // seul l'en-tête du document le dit. Mot présent dans les 400 premiers caractères (en-tête), jamais plus loin.
  if (/addendum|avis de prorogation|avis rectificatif|erratum/.test(head.slice(0, 400))) return "rectificatif";
  if (/plan de passation|plan previsionnel/.test(head)) return "plan";
  if (
    /notifi\w*\s+(?:definitive\s+|provisoire\s+)?(?:de\s+|d')?l?'?attribution|attribution\s+(?:definitive|provisoire)\s+du\s+marche|avis\s+d'?\s*attribution|proces verbal d'?\s*attribution|short\s?list|liste\s+restreinte|je vous notifie/.test(
      head
    )
  ) {
    return "attribution";
  }
  return null;
}
