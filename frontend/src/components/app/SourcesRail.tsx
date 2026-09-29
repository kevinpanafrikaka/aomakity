import type { SourceProfile } from "../../lib/api";
import { SourceAvatar } from "../SourceBadge";

// Rangée de « stories » : une pastille par source ; un point vert signale des AO arrivés depuis ta dernière visite.
export default function SourcesRail({
  sources,
  selected,
  onSelect,
}: {
  sources: SourceProfile[];
  selected: string | null;
  onSelect: (slug: string | null) => void;
}) {
  if (sources.length === 0) return null;
  const ordered = [...sources].sort((a, b) => Number(!!b.following) - Number(!!a.following));
  return (
    <div className="-mx-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0" role="group" aria-label="Filtrer par source">
      <ul className="flex gap-3">
        {ordered.map((source) => {
          const active = selected === source.slug;
          const fresh = (source.new_count ?? 0) > 0;
          return (
            <li key={source.slug} className="w-[84px] shrink-0">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(active ? null : source.slug)}
                className="flex w-full cursor-pointer flex-col items-center gap-1.5"
              >
                <span className={`relative rounded-full p-[3px] ${active ? "bg-lime" : fresh ? "bg-lime/60" : "bg-line"}`}>
                  <span className="block rounded-full bg-white p-[2px]">
                    <SourceAvatar source={source} size={62} />
                  </span>
                  {fresh && (
                    <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-lime px-1 text-center text-[11px] font-bold leading-5 text-ink">
                      {source.new_count}
                    </span>
                  )}
                </span>
                <span className={`w-full truncate text-center text-xs ${active ? "font-bold text-ink" : "font-semibold text-ink-soft"}`}>
                  {source.name.split(" ")[0]}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
