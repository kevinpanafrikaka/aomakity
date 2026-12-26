import { SourceAvatar } from "../SourceBadge";
import type { SourceProfile } from "../../lib/api";

// Visuel de l'en-tête « À propos » (26/12/2026) : les logos des vraies sources, éparpillés sur deux cercles autour du
// globe d'AOMakity, reliés au centre par des traits pointillés. Il illustre la phrase « partout → rassemblés ».

// Positions en % du carré (centre 50/50) : 4 sur le cercle intérieur, 6 sur le cercle extérieur.
const SPOTS = [
  [50, 18], [82, 50], [50, 82], [18, 50],
  [24, 16], [80, 18], [96, 64], [70, 92], [22, 86], [4, 34],
];

export default function SourcesOrbit({ sources }: { sources: SourceProfile[] }) {
  const shown = sources.slice(0, SPOTS.length);
  return (
    <div aria-hidden="true" className="relative mx-auto aspect-square w-full max-w-[460px]">
      <div className="absolute inset-[18%] rounded-full border border-dashed border-white/15" />
      <div className="absolute inset-[2%] rounded-full border border-white/[0.07]" />
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
        {shown.map((_, i) => (
          <line
            key={i}
            x1={SPOTS[i][0]}
            y1={SPOTS[i][1]}
            x2="50"
            y2="50"
            stroke="rgba(156,204,101,0.22)"
            strokeWidth="0.35"
            strokeDasharray="1.2 1.6"
          />
        ))}
      </svg>
      <div className="absolute left-1/2 top-1/2 flex h-[26%] w-[26%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-lime shadow-[0_0_0_14px_rgba(124,179,66,0.12),0_0_60px_rgba(124,179,66,0.35)]">
        <img src="/brand/globe-blanc.png" alt="" className="h-[62%] w-[62%]" />
      </div>
      {shown.map((source, i) => (
        <div
          key={source.id}
          className="orbit-float absolute -translate-x-1/2 -translate-y-1/2 rounded-full shadow-lg ring-4 ring-darker"
          style={{ left: `${SPOTS[i][0]}%`, top: `${SPOTS[i][1]}%`, animationDelay: `${(i % 5) * -1.3}s` }}
        >
          <SourceAvatar source={source} size={i < 4 ? 58 : 46} />
        </div>
      ))}
    </div>
  );
}
