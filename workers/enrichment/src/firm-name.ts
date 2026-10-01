// Fiches entreprises (attributaires) : regroupement des variantes d'un même nom et type probable.
// Pur (pas d'accès à la base) pour pouvoir être essayé hors du worker.

export type FirmKind = "entreprise" | "association" | "public" | "groupement" | "personne" | "inconnu";

const strip = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Formes juridiques et mots de tête qui ne distinguent pas deux entreprises (« GUICOPRES BTP » = « Société GUICOPRES-BTP SARL »).
const LEGAL = /\b(sarlu|sarl|sas|sasu|sa|s\.a\.r\.l|s\.a|inc|ltd|llc|gmbh|ets|etablissements?|societe|entreprise|sté|ste)\b/g;

// Clé de comparaison : accents, casse, ponctuation, formes juridiques et sigles entre parenthèses ignorés.
export function firmKey(name: string): string {
  return strip(name)
    .replace(/\([^)]*\)/g, " ")
    .replace(/[’'`]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(LEGAL, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function firmSlug(name: string): string {
  return firmKey(name).replace(/ /g, "-").slice(0, 80);
}

export function firmInitials(name: string): string {
  const acronym = /\(([A-Z]{2,8})\)\s*$/.exec(name);
  if (acronym) return (acronym[1] as string).slice(0, 4);
  const words = name.replace(/\(.*?\)/g, "").split(/[\s'’-]+/).filter((w) => w.length > 2 && !/^(des|les|de|du|la|le|et|aux|pour|en|sarl|sarlu|sas|ets)$/i.test(w));
  return words.slice(0, 3).map((w) => (w[0] as string).toUpperCase()).join("") || name.slice(0, 2).toUpperCase();
}

// Type probable d'après le nom, sans IA. En cas de doute (`review = true`), la fiche reste en brouillon et attend Kevin.
// Une « personne » n'est jamais publiée : seules des entreprises, associations et organismes ont une fiche publique.
export function guessFirmKind(name: string): { kind: FirmKind; review: boolean } {
  const t = strip(name);
  const numberWords = /\b(milliards?|millions?|mille|cent)\b/.test(t); // erreur de lecture probable (« Cinq milliards deux cent Socomind SARL »)
  if (/\b(groupement|grpt|consortium|joint venture)\b|\bet cabinet\b/.test(t)) return { kind: "groupement", review: true };
  if (/\b(ong|association|fondation|cooperative|soutien|organisation|initiatives communautaires)\b/.test(t)) return { kind: "association", review: numberWords };
  if (/\b(direction g\w*rale|institut national|ministere|agence nationale|office national|universite)\b/.test(t)) return { kind: "public", review: numberWords };
  if (/\bs\.?a\b|\b(sarlu|sarl|sas|inc|ltd|ets|travaux|etablissements?|societe|entreprise|btp|business|services?|multi|construction|transport|imprimerie|garage|prestations?|studio|energy|cabinet|group)\b/.test(t)) {
    return { kind: "entreprise", review: numberWords };
  }
  const words = name.trim().split(/\s+/);
  const allCaps = words.every((w) => /^[\p{Lu}][\p{L}'’-]*$/u.test(w));
  if (allCaps && words.length >= 2 && words.length <= 3) return { kind: "personne", review: true };
  return { kind: "inconnu", review: true };
}

// Retrouve la fiche d'un nom d'entreprise (nom exact, puis même clé de comparaison) ou crée un brouillon à valider.
export async function ensureFirm(db: D1Database, name: string): Promise<string> {
  const alias = name.trim().toLowerCase();
  const known = await db.prepare(`SELECT firm_id FROM firm_aliases WHERE alias = ?`).bind(alias).first<{ firm_id: string }>();
  if (known) return known.firm_id;
  const slug = firmSlug(name) || "entreprise";
  let firm = await db.prepare(`SELECT id FROM firms WHERE slug = ?`).bind(slug).first<{ id: string }>();
  if (!firm) {
    const { kind, review } = guessFirmKind(name);
    const id = `firm_${slug}`;
    await db
      .prepare(`INSERT OR IGNORE INTO firms (id, slug, name, kind, initials, needs_review) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id, slug, name.trim(), kind, firmInitials(name), review ? 1 : 0)
      .run();
    firm = { id };
  }
  await db.prepare(`INSERT OR IGNORE INTO firm_aliases (alias, firm_id) VALUES (?, ?)`).bind(alias, firm.id).run();
  return firm.id;
}
