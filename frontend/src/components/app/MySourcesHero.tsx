import type { RefObject } from "react";
import { BellRing, CalendarClock, Rss, Sparkles, Users, X } from "lucide-react";
import { SourceAvatar } from "../SourceBadge";
import FilterBar, { NO_FILTERS, type FeedFilters } from "./FilterBar";
import { toggleFollow, type SourceProfile } from "../../lib/api";

// En-tête de « Mes sources » (30/09/2026), construit comme la carte de « Appels d'offres » : titre et phrase de résumé,
// rangée des sources suivies (un clic filtre le fil), tuiles cliquables, filtres.

export type SourceTile = "news" | "soon" | "today";

export function MySourcesHero({
  followed,
  activeSlug,
  onPick,
  counts,
  activeTile,
  onTile,
  filters,
  onFilters,
  onClear,
  total,
  loading,
  feedRef,
}: {
  followed: SourceProfile[];
  activeSlug: string | null;
  onPick: (slug: string | null) => void;
  counts: { news: number; soon: number; today: number } | null;
  activeTile: SourceTile | null;
  onTile: (tile: SourceTile) => void;
  filters: FeedFilters;
  onFilters: (filters: FeedFilters) => void;
  onClear: () => void;
  total: number;
  loading: boolean;
  feedRef: RefObject<HTMLDivElement | null>;
}) {
  const n = followed.length;
  const news = counts?.news ?? followed.reduce((sum, s) => sum + (s.new_count ?? 0), 0);
  const sentence =
    n === 0
      ? "Tu ne suis aucune source pour le moment."
      : `${n} source${n > 1 ? "s" : ""} suivie${n > 1 ? "s" : ""} · ${news > 0 ? `${news} nouveau${news > 1 ? "x" : ""} depuis ta dernière visite` : "rien de nouveau depuis ta dernière visite"}`;
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS) || activeTile === "news" || activeSlug !== null;

  const tiles: Array<{ key: SourceTile; icon: typeof Rss; value: number | undefined; label: string; short: string; urgent: boolean }> = [
    { key: "news", icon: BellRing, value: counts?.news, label: "nouveaux pour toi", short: "nouveaux", urgent: false },
    { key: "soon", icon: CalendarClock, value: counts?.soon, label: "se terminent cette semaine", short: "cette semaine", urgent: (counts?.soon ?? 0) > 0 },
    { key: "today", icon: Sparkles, value: counts?.today, label: "publiés aujourd'hui", short: "aujourd'hui", urgent: false },
  ];

  return (
    <section className="mt-4 rounded-xl border border-line bg-white">
      <div className={`${n === 0 ? "rounded-xl" : "rounded-t-xl"} bg-gradient-to-br from-[#eef6e0] via-[#f6faef] to-white px-4 pb-4 pt-4 sm:px-5`}>
        <div className="flex items-start justify-between gap-3">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft">
            <Rss className="h-4 w-4 text-lime" aria-hidden="true" /> Ton fil de sources
          </p>
          <a href="/app/sources" className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-ink-soft hover:bg-white hover:text-ink">
            <Users className="h-4 w-4 text-lime" aria-hidden="true" />
            Toutes les sources
          </a>
        </div>
        <h1 className="mt-1 font-head text-[28px] font-bold leading-tight text-ink">Mes sources</h1>
        <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">{sentence}</p>
      </div>

      {n > 0 && (
        <div className="px-4 pb-4 sm:px-5">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrer par source">
            <button
              type="button"
              onClick={() => onPick(null)}
              aria-pressed={activeSlug === null}
              className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold ${activeSlug === null ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-lime"}`}
            >
              Toutes
            </button>
            {followed.map((source) => (
              <button
                key={source.slug}
                type="button"
                onClick={() => onPick(activeSlug === source.slug ? null : source.slug)}
                aria-pressed={activeSlug === source.slug}
                className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border py-1 pl-1.5 pr-3.5 text-sm font-semibold ${activeSlug === source.slug ? "border-lime bg-[#f3f8ea] ring-2 ring-lime/30" : "border-line bg-white hover:border-lime"}`}
              >
                <SourceAvatar source={source} size={30} />
                <span className="text-ink">{source.name}</span>
                {(source.new_count ?? 0) > 0 && (
                  <span className="min-w-5 rounded-full bg-red-600 px-1.5 text-center text-[11px] font-bold leading-5 text-white" aria-label={`${source.new_count} nouveaux`}>
                    {source.new_count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {tiles.map((tile) => {
              const Icon = tile.icon;
              const active = activeTile === tile.key;
              const urgent = tile.urgent && tile.key === "soon";
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={() => onTile(tile.key)}
                  aria-pressed={active}
                  className={`flex min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-lg border bg-white px-2.5 py-1.5 text-left transition hover:border-lime sm:flex-row sm:items-center sm:gap-2 sm:py-2 ${active ? "border-lime ring-2 ring-lime/30" : urgent ? "border-red-200" : "border-line"}`}
                >
                  <span className={`font-head text-lg font-bold leading-none sm:text-xl ${urgent ? "text-red-700" : "text-ink"}`}>{tile.value ?? "–"}</span>
                  <span className="min-w-0 text-[11px] font-semibold leading-tight text-ink-soft sm:text-xs">
                    <span className="sm:hidden">{tile.short}</span>
                    <span className="hidden sm:inline">{tile.label}</span>
                  </span>
                  <Icon className={`ml-auto hidden h-4 w-4 shrink-0 sm:block ${urgent ? "text-red-500" : "text-lime"}`} aria-hidden="true" />
                </button>
              );
            })}
          </div>

          <div ref={feedRef} className="mt-3 scroll-mt-16 border-t border-line pt-3">
            <FilterBar filters={filters} onChange={onFilters} />
          </div>
          {filtered && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-ink-soft" aria-live="polite">
              <span>{loading && total === 0 ? "Chargement…" : `${total} ${total > 1 ? "appels d'offres affichés" : "appel d'offres affiché"}`}</span>
              <button type="button" onClick={onClear} className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full bg-[#f0f3ee] px-3 text-ink hover:bg-line">
                <X className="h-3.5 w-3.5" aria-hidden="true" /> Tout effacer
              </button>
            </p>
          )}
        </div>
      )}
    </section>
  );
}

// Aucune source suivie : au lieu d'un simple lien, les sources disponibles avec un bouton Suivre.
export function SuggestSources({ sources, onFollowed }: { sources: SourceProfile[]; onFollowed: (slug: string) => void }) {
  const list = [...sources].filter((s) => !s.following).sort((a, b) => b.tender_count - a.tender_count);
  return (
    <section className="mt-3 rounded-xl border border-line bg-white p-4 sm:p-5">
      <h2 className="font-head text-lg font-bold text-ink">Choisis les sources à suivre</h2>
      <p className="mt-1 text-sm text-ink-soft">Leurs nouveaux appels d'offres apparaissent ici, avec une pastille rouge sur la cloche. Tu peux en suivre autant que tu veux.</p>
      <ul className="mt-3 divide-y divide-line">
        {list.map((source) => (
          <li key={source.slug} className="flex items-center gap-3 py-3">
            <SourceAvatar source={source} size={44} />
            <div className="min-w-0 flex-1">
              <a href={`/app/sources/${source.slug}`} className="block truncate text-[15px] font-bold text-ink hover:text-lime">{source.name}</a>
              <p className="text-[13px] text-ink-soft">{source.tender_count} appel{source.tender_count > 1 ? "s" : ""} d'offres ouvert{source.tender_count > 1 ? "s" : ""}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  if ((await toggleFollow(source.slug)) === true) onFollowed(source.slug);
                } catch {
                  // échec réseau : rien ne change
                }
              }}
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded bg-lime px-5 text-sm font-semibold text-ink hover:bg-[#9ccc65]"
            >
              Suivre
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
