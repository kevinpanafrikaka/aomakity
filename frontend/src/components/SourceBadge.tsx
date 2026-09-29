import type { SourceProfile } from "../lib/api";
import VerifiedBadge from "./icons/VerifiedBadge";

// Pastille de couleur + initiales : on n'utilise pas les logos des sources sans leur accord.
export function SourceAvatar({ source, size = 28 }: { source: Pick<SourceProfile, "accent_color" | "initials" | "name">; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: source.accent_color ?? "#16211A", width: size, height: size, fontSize: size * 0.4 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white"
    >
      {source.initials ?? source.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

export default function SourceBadge({ source }: { source: SourceProfile }) {
  return (
    <a
      href={`/sources/${source.slug}`}
      className="inline-flex min-h-11 items-center gap-2 rounded-full pr-2 text-sm font-semibold text-ink hover:text-lime"
      title={`Voir la fiche de ${source.name}`}
    >
      <SourceAvatar source={source} />
      <span>{source.name}</span>
      {source.verified === 1 && <VerifiedBadge />}
    </a>
  );
}
