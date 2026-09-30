import { Bookmark, CalendarClock, Archive, Rss, Search } from "lucide-react";
import Dropdown from "./Dropdown";
import type { FavFilters, FavSort, FavTile } from "../../lib/favorites";
import { NO_FAV_FILTERS } from "../../lib/favorites";

// En-tête de « Favoris » (30/09/2026), construit comme ceux d'« Appels d'offres » et de « Mes sources » : titre, phrase de
// résumé, tuiles cliquables, filtres. Adapté aux favoris : on y suit surtout les échéances, et les clôturés restent visibles.

export function MyFavoritesHero({
  stats,
  tile,
  onTile,
  filters,
  onFilters,
  options,
  shown,
  query,
  onClear,
}: {
  stats: { total: number; soon: number; closed: number };
  tile: FavTile;
  onTile: (tile: FavTile) => void;
  filters: FavFilters;
  onFilters: (filters: FavFilters) => void;
  options: { sectors: string[]; regions: string[]; types: string[] };
  shown: number;
  query: string;
  onClear: () => void;
}) {
  const { total, soon, closed } = stats;
  const parts = [
    `${total} enregistré${total > 1 ? "s" : ""}`,
    soon > 0 ? `${soon} se termine${soon > 1 ? "nt" : ""} cette semaine` : null,
    closed > 0 ? `${closed} clôturé${closed > 1 ? "s" : ""}` : null,
  ].filter(Boolean);
  const sentence = total === 0 ? "Tu n'as encore rien enregistré." : parts.join(" · ");
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FAV_FILTERS) || tile !== null || query !== "";
  const set = <K extends keyof FavFilters>(key: K, value: FavFilters[K]) => onFilters({ ...filters, [key]: value });

  const tiles: Array<{ key: FavTile; icon: typeof Bookmark; value: number; label: string; short: string; urgent: boolean }> = [
    { key: null, icon: Bookmark, value: total, label: "enregistrés", short: "enregistrés", urgent: false },
    { key: "soon", icon: CalendarClock, value: soon, label: "se terminent cette semaine", short: "cette semaine", urgent: soon > 0 },
    { key: "closed", icon: Archive, value: closed, label: "clôturés", short: "clôturés", urgent: false },
  ];

  return (
    <section className="mt-4 rounded-xl border border-line bg-white">
      <div className={`${total === 0 ? "rounded-xl" : "rounded-t-xl"} bg-gradient-to-br from-[#eef6e0] via-[#f6faef] to-white px-4 pb-4 pt-4 sm:px-5`}>
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft">
          <Bookmark className="h-4 w-4 text-lime" aria-hidden="true" /> Ta liste de suivi
        </p>
        <h1 className="mt-1 font-head text-[28px] font-bold leading-tight text-ink">Favoris</h1>
        <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">{sentence}</p>
      </div>

      {total > 0 && (
        <div className="px-4 pb-4 sm:px-5">
          <div className="grid grid-cols-3 gap-2">
            {tiles.map((t) => {
              const Icon = t.icon;
              const active = tile === t.key;
              return (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => onTile(active ? null : t.key)}
                  aria-pressed={active}
                  className={`flex min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-lg border bg-white px-2.5 py-1.5 text-left transition hover:border-lime sm:flex-row sm:items-center sm:gap-2 sm:py-2 ${active ? "border-lime ring-2 ring-lime/30" : t.urgent ? "border-red-200" : "border-line"}`}
                >
                  <span className={`font-head text-lg font-bold leading-none sm:text-xl ${t.urgent ? "text-red-700" : "text-ink"}`}>{t.value}</span>
                  <span className="min-w-0 text-[11px] font-semibold leading-tight text-ink-soft sm:text-xs">
                    <span className="sm:hidden">{t.short}</span>
                    <span className="hidden sm:inline">{t.label}</span>
                  </span>
                  <Icon className={`ml-auto hidden h-4 w-4 shrink-0 sm:block ${t.urgent ? "text-red-500" : "text-lime"}`} aria-hidden="true" />
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid min-w-0 grid-cols-3 gap-2 sm:flex-1">
              <Dropdown label="Secteur" placeholder="Secteur" clearLabel="Tous" value={filters.sector} onChange={(v) => set("sector", v)} options={options.sectors.map((v) => ({ value: v, label: v }))} />
              <Dropdown label="Région" placeholder="Région" clearLabel="Toutes" value={filters.region} onChange={(v) => set("region", v)} options={options.regions.map((v) => ({ value: v, label: v }))} />
              <Dropdown label="Type de marché" placeholder="Type" clearLabel="Tous" value={filters.type} onChange={(v) => set("type", v)} options={options.types.map((v) => ({ value: v, label: v }))} />
            </div>
            <div className="flex items-center gap-1 sm:self-end">
              <span className="text-sm font-semibold text-ink-soft">Trier</span>
              <Dropdown
                label="Trier par"
                placeholder="Clôture proche"
                variant="plain"
                align="right"
                value={filters.sort}
                onChange={(v) => set("sort", (v || "deadline") as FavSort)}
                options={[
                  { value: "deadline", label: "Clôture proche" },
                  { value: "saved", label: "Enregistrés récemment" },
                  { value: "recent", label: "Plus récents" },
                ]}
              />
            </div>
          </div>

          {filtered && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-ink-soft" aria-live="polite">
              <span>{shown} {shown > 1 ? "favoris affichés" : "favori affiché"}{query ? ` pour « ${query} »` : ""}</span>
              <button type="button" onClick={onClear} className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full bg-[#f0f3ee] px-3 text-ink hover:bg-line">
                Tout effacer
              </button>
            </p>
          )}
        </div>
      )}
    </section>
  );
}

// Aucun favori : on explique le geste et on propose où aller.
export function FavoritesEmpty({ onBrowse, onSources }: { onBrowse: () => void; onSources: () => void }) {
  const steps = [
    { icon: Search, title: "Repère un appel d'offres", text: "Dans le fil ou en cherchant par mot-clé." },
    { icon: Bookmark, title: "Touche « Enregistrer »", text: "Le marque-page sous la carte l'ajoute ici." },
    { icon: CalendarClock, title: "Retrouve-le avant l'échéance", text: "Avec son compte à rebours, trié du plus urgent au moins urgent." },
  ];
  return (
    <section className="mt-3 rounded-xl border border-line bg-white p-4 sm:p-5">
      <h2 className="font-head text-lg font-bold text-ink">Garde de côté ce qui t'intéresse</h2>
      <ol className="mt-3 space-y-3">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <li key={step.title} className="flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f0f3ee] text-lime"><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span>
                <span className="block text-[15px] font-bold text-ink">{index + 1}. {step.title}</span>
                <span className="block text-sm text-ink-soft">{step.text}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={onBrowse} className="inline-flex min-h-11 cursor-pointer items-center rounded bg-lime px-5 text-sm font-semibold text-ink hover:bg-[#9ccc65]">
          Parcourir les appels d'offres
        </button>
        <button type="button" onClick={onSources} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded border border-line px-4 text-sm font-semibold text-ink hover:border-lime">
          <Rss className="h-4 w-4 text-lime" aria-hidden="true" /> Mes sources
        </button>
      </div>
    </section>
  );
}
