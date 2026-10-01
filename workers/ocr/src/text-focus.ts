// Réduit un long texte à une taille donnée SANS perdre ce qui compte pour une date limite (01/10/2026). Avant, on ne gardait que le début
// (slice(0, N)) : une date écrite à la dernière page d'un document de 9 pages n'était jamais vue (vu sur src_jaoguinee_7755).
// On garde le début, la fin (modalités de dépôt) et, entre les deux, les lignes qui parlent de date limite / dépôt / soumission.
// Copie identique dans ocr/src/text-focus.ts (les workers ne partagent pas de code).
const KEYWORDS =
  /(date\s+limite|limite\s+de\s+(?:d[ée]p[oô]t|soumission|r[ée]ception|remise)|au\s+plus\s+tard|avant\s+le\b|d[ée]lai\s+de\s+(?:d[ée]p[oô]t|soumission|remise|r[ée]ception)|d[ée]p[oô]t\s+des\s+(?:offres|candidatures|dossiers|plis)|remise\s+des\s+(?:offres|candidatures|plis)|date\s+de\s+d[ée]p[oô]t|cl[oô]ture|soumission|manifestation\s+d.int[ée]r[eê]t)/i;

export function focusText(text: string, max: number): string {
  if (text.length <= max) return text;
  const headLen = Math.floor(max * 0.6);
  const tailLen = Math.floor(max * 0.2);
  const head = text.slice(0, headLen);
  const tail = text.slice(text.length - tailLen);
  const lines = text.slice(headLen, text.length - tailLen).split("\n");
  const keep = new Set<number>();
  let budget = max - headLen - tailLen - 20;
  for (let i = 0; i < lines.length && budget > 0; i++) {
    if (!KEYWORDS.test(lines[i] as string)) continue;
    for (const j of [i - 1, i, i + 1]) {
      if (j < 0 || j >= lines.length || keep.has(j)) continue;
      keep.add(j);
      budget -= (lines[j] as string).length + 1;
    }
  }
  const middle = [...keep].sort((a, b) => a - b).map((i) => lines[i]).join("\n");
  return `${head}\n[…]\n${middle}\n[…]\n${tail}`;
}
