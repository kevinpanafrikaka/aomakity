// Dates relatives du fil (« il y a 2 h », « Se termine dans 3 jours »). Les dates des AO n'ont souvent pas d'heure :
// on raisonne en jours calendaires.
const DAY = 86_400_000;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function parse(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function timeAgo(value: string | null): string | null {
  const date = parse(value);
  if (!date) return null;
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY);
  if (days <= 0) return "aujourd'hui";
  if (days === 1) return "hier";
  if (days < 30) return `${days} j`;
  const months = Math.floor(days / 30);
  return months < 12 ? `${months} mois` : `${Math.floor(months / 12)} an${months >= 24 ? "s" : ""}`;
}

export function isRecent(value: string | null, days = 3): boolean {
  const date = parse(value);
  return !!date && (startOfDay(new Date()) - startOfDay(date)) / DAY <= days;
}

// Jours restants avant la date limite (négatif = dépassée), null si inconnue.
export function daysUntil(value: string | null): number | null {
  const date = parse(value);
  return date ? Math.round((startOfDay(date) - startOfDay(new Date())) / DAY) : null;
}

const SHORT_DATE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
export function shortDate(value: string | null): string {
  const date = parse(value);
  return date ? SHORT_DATE.format(date) : "";
}

export function deadlineLabel(days: number): string {
  if (days < 0) return "Clôturé";
  if (days === 0) return "Se termine aujourd'hui";
  if (days === 1) return "Se termine demain";
  return `Se termine dans ${days} jours`;
}
