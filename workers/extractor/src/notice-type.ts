// Type d'avis d'après le titre (30/09/2026). Seuls les vrais appels d'offres ('opportunity') sont montrés : les
// attributions, procès-verbaux, plans de passation et rectificatifs sont conservés en base (status = 'excluded',
// réversible) mais masqués partout et jamais résumés par l'IA. Les mêmes règles existent en SQL dans
// migrations/022-notice-type.sql (rattrapage des AO existants) : les garder synchronisées.
export type NoticeType = "opportunity" | "attribution" | "plan" | "rectificatif" | "info";

const RULES: Array<{ type: Exclude<NoticeType, "opportunity">; pattern: RegExp }> = [
  { type: "plan", pattern: /plan\s+de\s+passation|plan\s+pr[ée]visionnel|plan\s+annuel|\bPPM\b|avis\s+g[ée]n[ée]ral(?:e)?\s+de\s+passation/i },
  {
    type: "attribution",
    pattern: /attribu|r[ée]sultats?\b|proc[èe]s[-\s]verbal|\bPV\b|adjudicat/i,
  },
  {
    type: "rectificatif",
    pattern: /rectificatif|prorogation|\breport(?:é|s)?\b|annulation|infructueu|erratum|additif|modificatif/i,
  },
];

// Communiqués de presse du DGCMP (01/10/2026) : "DGCMP/ Réunion de Direction", "DGCMP / Présentation des vœux
// du Nouvel An...", "La DGCMP poursuit son marathon de sensibilisation..." — aucun document, jamais une opportunité.
// Un vrai avis DGCMP (AO, manifestation d'intérêt, attribution, plan, rectificatif) commence toujours par "Avis" ;
// un titre qui mentionne DGCMP sans ce mot est donc un communiqué. Règle reprise en SQL dans la migration associée.
const PRESS_RELEASE_PATTERN = /dgcmp/i;
const AVIS_PATTERN = /\bavis\b/i;

export function classifyNotice(title: string): NoticeType {
  for (const rule of RULES) if (rule.pattern.test(title)) return rule.type;
  if (PRESS_RELEASE_PATTERN.test(title) && !AVIS_PATTERN.test(title)) return "info";
  return "opportunity";
}
