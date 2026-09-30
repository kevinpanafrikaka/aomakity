// Type d'avis d'après le titre (30/09/2026). Seuls les vrais appels d'offres ('opportunity') sont montrés : les
// attributions, procès-verbaux, plans de passation et rectificatifs sont conservés en base (status = 'excluded',
// réversible) mais masqués partout et jamais résumés par l'IA. Les mêmes règles existent en SQL dans
// migrations/022-notice-type.sql (rattrapage des AO existants) : les garder synchronisées.
export type NoticeType = "opportunity" | "attribution" | "plan" | "rectificatif";

const RULES: Array<{ type: Exclude<NoticeType, "opportunity">; pattern: RegExp }> = [
  { type: "plan", pattern: /plan\s+de\s+passation|plan\s+pr[ée]visionnel|plan\s+annuel|\bPPM\b/i },
  {
    type: "attribution",
    pattern: /attribu|r[ée]sultats?\b|proc[èe]s[-\s]verbal|\bPV\b|adjudicat/i,
  },
  {
    type: "rectificatif",
    pattern: /rectificatif|prorogation|\breport(?:é|s)?\b|annulation|infructueu|erratum|additif|modificatif/i,
  },
];

export function classifyNotice(title: string): NoticeType {
  for (const rule of RULES) if (rule.pattern.test(title)) return rule.type;
  return "opportunity";
}
