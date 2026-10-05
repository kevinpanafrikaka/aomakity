// Recherche déterministe (sans IA) d'une date limite de dépôt dans tout le texte d'un avis (01/10/2026). Sert de filet derrière l'IA :
// une date n'est retenue que si, dans les ~110 caractères qui la précèdent, on trouve une formule de date limite ET un objet de dépôt
// (offres, candidatures, dossiers, manifestations...), sans mot de livraison/ouverture/visite/validité plus près de la date.
// Exemples retenus : « Date limite de dépôt des offres : 07/10/2026 », « candidatures ... au plus tard le 31 octobre 2026 ».
// Écartés : « livré avant le 31 mars 2027 » (aucun objet de dépôt), « ouverture des plis le 12/10/2026 ».
const MONTHS: Record<string, string> = {
  janvier: "01", fevrier: "02", mars: "03", avril: "04", mai: "05", juin: "06", juillet: "07",
  aout: "08", septembre: "09", octobre: "10", novembre: "11", decembre: "12",
};
const POSITIVE = /(date\s+limite|limite\s+de\s+(?:depot|soumission|reception|remise)|delai\s+de\s+(?:depot|soumission|remise|reception)|au\s+plus\s+tard|avant\s+le\b|jusqu'au|date\s+de\s+cloture|cloture\s+des|depot\s+des|remise\s+des|doivent\s+etre\s+(?:deposes|remis|envoyes|transmis|soumis))/g;
const SUBJECT = /(offres?|candidatures?|dossiers?|plis|propositions?|manifestations?|soumission|depot|remise|reception|expressions?\s+d)/;
const NEGATIVE = /(livr|execution|ouverture|visite|validite|valable|a compter|garantie|signature|contrat|demarrage|commencement|debut|mise en oeuvre|realisation|publication|paiement|reglement|reunion|atelier|formation|inscription)/g;
// Un titre numéroté (« 10. Date prévue... ») entre la formule et la date : la date appartient à une autre rubrique.
const HEADING = /\n\s*\d{1,2}\s*[.)]\s*\S/;

// Les tableaux lus par Markdown/OCR contiennent des <br> en pleine date (« Mercredi 29<br>octobre 2025 ») : remplacés par une espace.
const fold = (text: string) => text.replace(/<br\s*\/?>/gi, " ").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’`]/g, "'");
const pad = (n: string) => n.padStart(2, "0");

interface Found {
  iso: string;
  index: number;
}

function datesWithPositions(folded: string): Found[] {
  const found: Found[] = [];
  for (const m of folded.matchAll(/\b(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(20\d\d)\b/g)) found.push({ iso: `${m[3]}-${pad(m[2]!)}-${pad(m[1]!)}`, index: m.index ?? 0 });
  for (const m of folded.matchAll(/\b(\d{1,2})(?:er)?\s+(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+(20\d\d)\b/g)) {
    found.push({ iso: `${m[3]}-${MONTHS[m[2]!]}-${pad(m[1]!)}`, index: m.index ?? 0 });
  }
  return found;
}

function validIso(iso: string): boolean {
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso && date.getUTCFullYear() >= 2020 && date.getUTCFullYear() <= 2031;
}

export function deadlineCandidates(text: string): string[] {
  const folded = fold(text);
  const out = new Set<string>();
  for (const { iso, index } of datesWithPositions(folded)) {
    if (!validIso(iso)) continue;
    const before = folded.slice(Math.max(0, index - 110), index);
    let lastPositive = -1;
    for (const m of before.matchAll(POSITIVE)) lastPositive = m.index ?? 0;
    if (lastPositive < 0 || !SUBJECT.test(before)) continue;
    let lastNegative = -1;
    for (const m of before.matchAll(NEGATIVE)) lastNegative = m.index ?? 0;
    if (lastNegative > lastPositive) continue;
    if (HEADING.test(before.slice(lastPositive))) continue;
    out.add(iso);
  }
  return [...out];
}

// Une seule date plausible = la date limite ; plusieurs dates différentes = ambigu, on ne tranche pas (l'IA ou l'humain décide).
export function findDeadlineInText(text: string): string | null {
  const candidates = deadlineCandidates(text);
  return candidates.length === 1 ? (candidates[0] as string) : null;
}

// Date corrompue dans le texte natif du PDF (05/10/2026, trouvé en audit sur des avis DGCMP) : « au plus tard le AA 2026
// à 10h 30 mn », « au plus tard, le Q61.05.12026 à 10h 00mn », parfois carrément vide (« au plus tard le\nà 10h 30 mn »).
// La formule de dépôt ET un repère horaire (« à XXh ») sont bien là, à quelques caractères l'un de l'autre, mais aucune
// date valide n'apparaît entre les deux : ce n'est pas une vraie absence de date, le texte est localement illisible à cet
// endroit (champ de formulaire ou police non standard dans le PDF d'origine). Sert à déclencher une relecture OCR ciblée
// (l'OCR lit l'image rendue de la page, pas le flux de texte corrompu) plutôt que d'abandonner.
const GARBLED_WINDOW = /(?:date\s+limite|au\s+plus\s+tard)[,]?\s*(?:le)?\s*([^\n]{0,30}?)\s*a\s*\d{1,2}\s*(?:h|heures?)/gi;
const MONTH_NAMES = /janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre/;

export function looksLikeGarbledDeadline(text: string): boolean {
  const folded = fold(text);
  for (const m of folded.matchAll(GARBLED_WINDOW)) {
    const between = m[1] ?? "";
    const hasNumericDate = /\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*20\d\d/.test(between);
    const hasWordDate = MONTH_NAMES.test(between) && /20\d\d/.test(between);
    if (!hasNumericDate && !hasWordDate) return true;
  }
  return false;
}
