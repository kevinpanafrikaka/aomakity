// Faits officiels fournis par la source (ex. fiche Telemo), placés avant le texte du document pour le résumé. Le texte d'un dossier d'appel
// d'offres garde parfois d'anciennes dates ou d'anciens montants (Telemo, 03/10/2026 : dépôt « 27 août » dans le dossier, 09/11/2026 sur la fiche).
export const FACTS_MARKER = "FAITS OFFICIELS DE LA FICHE";

export function withOfficialFacts(facts: string, text: string): string {
  return [
    `${FACTS_MARKER} (ils priment sur le texte du dossier ci-dessous : si le dossier cite une autre date de dépôt ou un autre montant de garantie, ignore-les et n'en parle pas) :`,
    facts,
    "",
    text,
  ].join("\n");
}
