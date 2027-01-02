import type { RefObject } from "react";
import { BellRing, Rss, Users } from "lucide-react";
import { SourceAvatar } from "../SourceBadge";
import FilterBar, { type FeedFilters } from "./FilterBar";
import { ActiveFilters, HERO_SECTION, HeroTiles, feedFilterChips } from "./HeroParts";
import { toggleFollow, type SourceProfile } from "../../lib/api";
import { buildSourcesSentence, cardTitle } from "../../lib/greeting-cards";
import { iconOf } from "../icons/CardIcon";

const SoonIcon = iconOf("limite");
const NewIcon = iconOf("resume");

// En-tête de « Mes sources » (30/09/2026), construit comme la carte de « Appels d'offres » : titre et phrase de résumé,
// rangée des sources suivies (un clic filtre le fil), tuiles cliquables, filtres.

export type SourceTile = "news" | "soon" | "today";

export function MySourcesHero({
  firstName,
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
  firstName: string | null;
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
  // Salutation et phrase écrites d'avance (lib/greeting-cards.ts) ; tant que les chiffres ne sont pas arrivés, une phrase neutre.
  const hour = new Date().getHours();
  const title = cardTitle(firstName, hour);
  const sentence = counts
    ? buildSourcesSentence({ firstName, hour, sources: n, news, soon: counts.soon })
    : n === 0
      ? "Tu ne suis aucune source pour le moment."
      : `${n} source${n > 1 ? "s" : ""} suivie${n > 1 ? "s" : ""}`;

  const chips = [
    ...(activeTile === "news" ? [{ key: "news", label: "Non vus", onRemove: () => onTile("news") }] : []),
    ...feedFilterChips(filters, onFilters),
  ];

  return (
    <section className={HERO_SECTION}>
      <div className="px-4 pb-3 pt-4 sm:px-5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft">
            <Rss className="h-4 w-4 text-lime" aria-hidden="true" /> Mes sources
          </p>
          <a href="/app/sources" className="-my-1 inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-ink-soft hover:bg-white hover:text-ink">
            <Users className="h-4 w-4 text-lime" aria-hidden="true" />
            Toutes les sources
          </a>
        </div>
        <h1 className="mt-1 font-head text-[28px] font-bold leading-tight text-ink">{title}</h1>
        <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">{sentence}</p>
      </div>

      {n > 0 && (
        <div className="px-4 pb-4 sm:px-5">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrer par source">
            <button
              type="button"
              onClick={() => onPick(null)}
              aria-pressed={activeSlug === null}
              className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold ${activeSlug === null ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink hover:border-lime"}`}
            >
              Toutes
            </button>
            {followed.map((source) => (
              <button
                key={source.slug}
                type="button"
                onClick={() => onPick(activeSlug === source.slug ? null : source.slug)}
                aria-pressed={activeSlug === source.slug}
                className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border py-1 pl-1.5 pr-3.5 text-sm font-semibold ${activeSlug === source.slug ? "border-lime bg-lime/15" : "border-line bg-white hover:border-lime"}`}
              >
                <SourceAvatar source={source} size={30} />
                <span className="text-ink">{source.name}</span>
                {(source.new_count ?? 0) > 0 && (
                  <span className="min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-5 text-white" aria-label={`${source.new_count} non vus`}>
                    {source.new_count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="mt-2">
            <HeroTiles
              tiles={[
                { key: "news", icon: BellRing, value: counts?.news, label: "non vus depuis ta dernière visite", short: "non vus", active: activeTile === "news", urgent: false, onClick: () => onTile("news") },
                { key: "soon", icon: SoonIcon, value: counts?.soon, label: "se terminent dans 7 jours", short: "7 jours", active: activeTile === "soon", urgent: (counts?.soon ?? 0) > 0, onClick: () => onTile("soon") },
                { key: "today", icon: NewIcon, value: counts?.today, label: "publiés aujourd'hui", short: "aujourd'hui", active: activeTile === "today", urgent: false, onClick: () => onTile("today") },
              ]}
            />
          </div>

          <div ref={feedRef} className="mt-2 scroll-mt-16 border-t border-line pt-3">
            <FilterBar filters={filters} onChange={onFilters} />
          </div>
          <ActiveFilters
            chips={chips}
            onClear={onClear}
            summary={loading && total === 0 ? "Chargement…" : `${total} ${total > 1 ? "appels d'offres affichés" : "appel d'offres affiché"}`}
          />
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
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-lg bg-lime px-5 text-sm font-bold text-darker hover:opacity-90"
            >
              Suivre
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
