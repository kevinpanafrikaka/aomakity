import { useState } from "react";
import type { SourceProfile } from "../lib/api";
import VerifiedBadge from "./icons/VerifiedBadge";

// Rond de la source : son logo s'il existe (sur fond blanc, sans rognage), sinon des initiales sur sa couleur.
export function SourceAvatar({
  source,
  size = 28,
}: {
  source: Pick<SourceProfile, "accent_color" | "initials" | "name"> & { logo_url?: string | null };
  size?: number;
}) {
  const [logoFailed, setLogoFailed] = useState(false);
  if (source.logo_url && !logoFailed) {
    return (
      <span
        style={{ width: size, height: size }}
        className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-white"
      >
        <img
          src={source.logo_url}
          alt=""
          loading="lazy"
          onError={() => setLogoFailed(true)}
          className="h-full w-full object-contain p-[8%]"
        />
      </span>
    );
  }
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
