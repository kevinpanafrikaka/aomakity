// Numéro WhatsApp (14/10/2026) : toujours enregistré au format international « +CCCNNNNNNNNN », sans espace, car
// c'est ce format que le worker `notification` enverra à l'API WhatsApp. Règles :
// - Guinée (+224) : mobile à 9 chiffres commençant par 6 (62x, 66x, 65x, 64x, 63x, 61x…) ;
// - autre pays : « + » puis 8 à 15 chiffres, le premier ne pouvant pas être 0 (norme E.164) ;
// - sans « + » : accepté seulement s'il s'agit d'un mobile guinéen à 9 chiffres (anciens numéros saisis librement).
// Renvoie le numéro normalisé, ou null si invalide.
export function normalizeWhatsapp(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const compact = input.replace(/[\s.\-()]/g, "");
  if (/^\+224/.test(compact)) return /^\+2246\d{8}$/.test(compact) ? compact : null;
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;
  if (/^6\d{8}$/.test(compact)) return `+224${compact}`;
  return null;
}
