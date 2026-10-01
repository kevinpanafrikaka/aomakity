// Lecture d'un article WordPress (API REST) d'avis d'appel d'offres : fonctions pures, sans réseau.

const GENERIC = new Set(
  "avis manifestation manifestations interet interets services service consultant consultants consultante recrutement appel appels offre offres pour dans cadre projet selection individuel individuelle individuels individus individu marche etude cabinet cabinets bureau relatif relative sans dune dun".split(" ")
);

const strip = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

// Mots distinctifs d'un titre (4 lettres ou plus, hors mots génériques des avis).
export function distinctiveWords(title: string): Set<string> {
  const words = strip(title).match(/[a-z0-9]{4,}/g) ?? [];
  return new Set(words.filter((w) => !GENERIC.has(w)));
}

// Même avis republié ? Titre normalisé identique, ou mots distinctifs très proches (au moins 3 mots, 60 % en commun).
export function sameNotice(a: string, b: string): boolean {
  const na = strip(a).replace(/[^a-z0-9]+/g, " ").trim();
  const nb = strip(b).replace(/[^a-z0-9]+/g, " ").trim();
  if (na.length >= 15 && na === nb) return true;
  const wa = distinctiveWords(a);
  const wb = distinctiveWords(b);
  const smaller = Math.min(wa.size, wb.size);
  if (smaller < 3) return false;
  let common = 0;
  for (const w of wa) if (wb.has(w)) common++;
  return common / (wa.size + wb.size - common) >= 0.6;
}

export function findPdfUrl(html: string): string | null {
  const m = /https:\/\/letravail224\.com\/wp-content\/uploads\/[^"'\s<>]+?\.pdf/i.exec(html);
  return m ? m[0] : null;
}

// Images de l'article (annonce publiée en image) : on remonte à l'original en retirant le suffixe de taille (-300x200).
export function findImageUrls(html: string): string[] {
  const urls = new Set<string>();
  for (const m of html.matchAll(/https:\/\/letravail224\.com\/wp-content\/uploads\/[^"'\s<>]+?\.(?:jpe?g|png|webp)/gi)) {
    urls.add(m[0].replace(/-\d{2,4}x\d{2,4}(\.[a-z]+)$/i, "$1"));
  }
  return [...urls].slice(0, 8);
}

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}
