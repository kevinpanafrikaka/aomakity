// Type d'avis d'après le titre (30/09/2026). Seuls les vrais appels d'offres ('opportunity') sont montrés : les
// attributions, procès-verbaux, plans de passation et rectificatifs sont conservés en base (status = 'excluded',
// réversible) mais masqués partout et jamais résumés par l'IA. Les mêmes règles existent en SQL dans
// migrations/022-notice-type.sql (rattrapage des AO existants) : les garder synchronisées.
export type NoticeType = "opportunity" | "attribution" | "plan" | "rectificatif" | "info";

const RULES: Array<{ type: Exclude<NoticeType, "opportunity">; pattern: RegExp }> = [
  { type: "plan", pattern: /plan\s+de\s+passation|plan\s+pr[ée]visionnel|plan\s+annuel|\bPPM\b|avis\s+g[ée]n[ée]ral(?:e)?\s+de\s+passation/i },
  {
    // attribu(?!taire) : « attributaire » seul (ex. « contrat cadre pluri attributaire ») ne suffit pas — ça décrit
    // un mécanisme d'un vrai appel d'offres, pas un avis d'attribution (06/10/2026, 2 faux positifs trouvés : des
    // avis « Avis d'Appel d'Offres... pluri attributaire » classés attribution à cause du seul mot « attributaire »).
    type: "attribution",
    pattern: /attribu(?!taire)|r[ée]sultats?\b|proc[èe]s[-\s]verbal|\bPV\b|adjudicat|notification\s+d['’]accord/i,
  },
  {
    type: "rectificatif",
    pattern: /rectificatif|addend(?:um|a)\b|prorogation|\breport(?:é|s)?\b|annulation|infructueu|erratum|additif|modificatif/i,
  },
];

// Communiqués de presse du DGCMP (01/10/2026) : "DGCMP/ Réunion de Direction", "DGCMP / Présentation des vœux
// du Nouvel An...", "La DGCMP poursuit son marathon de sensibilisation..." — aucun document, jamais une opportunité.
// Un vrai avis DGCMP (AO, manifestation d'intérêt, attribution, plan, rectificatif) commence toujours par "Avis" ;
// un titre qui mentionne DGCMP sans ce mot est donc un communiqué. Règle reprise en SQL dans la migration associée.
const PRESS_RELEASE_PATTERN = /dgcmp/i;
const AVIS_PATTERN = /\bavis\b/i;

// Deuxième filet, DGCMP seulement (05/10/2026, audit) : le flux DGCMP mélange aussi des actualités qui ne
// mentionnent jamais "DGCMP" dans leur titre — "Les VŒUX DU NOUVEL AN 2025...", "Sports/Culture : Labé vibre
// au rythme du Tournoi Foot...", une loi de finances, une lettre circulaire, un communiqué ZMAO — trouvées
// comptées comme AO "sans date limite" alors que ce n'en sont pas. Un vrai avis (AO, manifestation d'intérêt,
// attribution, plan, rectificatif, notification d'accord) contient toujours au moins un de ces mots ; sans
// aucun d'eux, ce n'est pas une opportunité. Scopé à src_dgcmp (les autres sources filtrent déjà ce genre de
// contenu dans leur propre extracteur) pour ne pas risquer de faux positifs ailleurs.
const NOTICE_KEYWORD_PATTERN =
  /avis|manifestation|offres?|passation|attribu|march[ée]s?\s+publics?|consultation|sollicitation|notification|rectificatif|r[ée]sultat|proc[èe]s[-\s]verbal|\bPV\b|s[ée]lection|recrutement|candidature|consultant|invitation|pr[ée]qualification|expression\s+d['’]int[ée]r[ée]t|\bPPM\b|plan\s+de\s+passation|accord[-\s]cadre/i;

export function classifyNotice(title: string, sourceId?: string): NoticeType {
  for (const rule of RULES) if (rule.pattern.test(title)) return rule.type;
  if (PRESS_RELEASE_PATTERN.test(title) && !AVIS_PATTERN.test(title)) return "info";
  if (sourceId === "src_dgcmp" && !NOTICE_KEYWORD_PATTERN.test(title)) return "info";
  return "opportunity";
}
