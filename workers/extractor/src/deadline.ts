// Date limite officielle fournie par une source (ex. `date_expiration` d'O'boulot) : plus fiable que l'extraction par IA,
// qui n'en trouvait que 14 sur 172 (essai du 30/09/2026). Renvoie « AAAA-MM-JJ » ou null si la valeur n'est pas crédible.
export function officialDeadline(value: string | null | undefined, publishedAt: string | null): string | null {
  if (!value) return null;
  const day = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null;
  const year = date.getUTCFullYear();
  if (year < 2025 || year > 2031) return null;
  // Une date limite antérieure à la publication est une erreur de saisie.
  if (publishedAt && day < publishedAt.slice(0, 10)) return null;
  return day;
}
