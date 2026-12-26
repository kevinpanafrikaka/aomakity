import type { CSSProperties } from "react";
import { SourceAvatar } from "../SourceBadge";
import type { SourceProfile } from "../../lib/api";

// Visuel de l'en-tête « À propos » (26/12/2026) : les logos des vraies sources, éparpillés sur deux cercles autour du
// globe d'AOMakity, reliés au centre par des traits pointillés. Il illustre la phrase « partout → rassemblés ».
// Mouvement (demande de Kevin, « plus de mouvement ») : les deux cercles tournent lentement en sens contraires, chaque
// logo tourne à l'envers pour rester droit et lisible, de petits points glissent des logos vers le globe (les avis
// « rassemblés ») et une onde part du globe. Tout s'arrête si l'appareil demande de réduire les animations.

// Positions en % du carré (centre 50/50). Cercle intérieur : rayon 32 ; cercle extérieur : rayon 46.
const INNER = [[50, 18], [82, 50], [50, 82], [18, 50]];
const OUTER = [[24, 16], [80, 18], [96, 64], [70, 92], [22, 86], [4, 34]];

function Ring({
  spots,
  sources,
  size,
  spin,
  delay,
}: {
  spots: number[][];
  sources: SourceProfile[];
  size: number;
  spin: string;
  delay: number;
}) {
  return (
    <div className={`orbit-layer absolute inset-0 ${spin}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
        {sources.map((_, i) => (
          <line
            key={i}
            x1={spots[i][0]}
            y1={spots[i][1]}
            x2="50"
            y2="50"
            stroke="rgba(156,204,101,0.22)"
            strokeWidth="0.35"
            strokeDasharray="1.2 1.6"
          />
        ))}
      </svg>
      {sources.map((_, i) => (
        <span
          key={`dot-${i}`}
          className="orbit-dot absolute h-1.5 w-1.5 rounded-full bg-lime-2 shadow-[0_0_8px_rgba(156,204,101,0.9)]"
          style={
            {
              left: `${spots[i][0]}%`,
              top: `${spots[i][1]}%`,
              "--dx": `${50 - spots[i][0]}cqw`,
              "--dy": `${50 - spots[i][1]}cqw`,
              animationDelay: `${delay + i * 0.9}s`,
            } as CSSProperties
          }
        />
      ))}
      {sources.map((source, i) => (
        <div
          key={source.id}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${spots[i][0]}%`, top: `${spots[i][1]}%` }}
        >
          <div className={`orbit-layer ${spin} orbit-reverse`}>
            <div
              className="orbit-float rounded-full shadow-lg ring-4 ring-darker"
              style={{ animationDelay: `${(i % 5) * -1.3}s` }}
            >
              <SourceAvatar source={source} size={size} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SourcesOrbit({ sources, compact = false }: { sources: SourceProfile[]; compact?: boolean }) {
  const inner = sources.slice(0, INNER.length);
  const outer = sources.slice(INNER.length, INNER.length + OUTER.length);
  return (
    <div aria-hidden="true" className={`relative mx-auto aspect-square w-full [container-type:inline-size] ${compact ? "max-w-[320px]" : "max-w-[460px]"}`}>
      <div className="absolute inset-[18%] rounded-full border border-dashed border-white/15" />
      <div className="absolute inset-[2%] rounded-full border border-white/[0.07]" />
      <Ring spots={OUTER} sources={outer} size={compact ? 34 : 46} spin="orbit-spin-slow" delay={0.4} />
      <Ring spots={INNER} sources={inner} size={compact ? 42 : 58} spin="orbit-spin" delay={0} />
      <div className="absolute left-1/2 top-1/2 h-[26%] w-[26%] -translate-x-1/2 -translate-y-1/2">
        <span className="orbit-wave absolute inset-0 rounded-full border-2 border-lime/60" />
        <span className="orbit-wave absolute inset-0 rounded-full border-2 border-lime/60" style={{ animationDelay: "1.5s" }} />
        <div className="relative flex h-full w-full items-center justify-center rounded-full bg-lime shadow-[0_0_0_14px_rgba(124,179,66,0.12),0_0_60px_rgba(124,179,66,0.35)]">
          <img src="/brand/globe-blanc.png" alt="" className="h-[62%] w-[62%]" />
        </div>
      </div>
    </div>
  );
}
