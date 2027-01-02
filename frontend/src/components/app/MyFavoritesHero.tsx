import { CardIcon } from "../icons/CardIcon";
import { useState } from "react";
import { Bookmark, CalendarClock, Archive, Rss, Search } from "lucide-react";
import Dropdown from "./Dropdown";
import { ActiveFilters, HERO_SECTION, HeroTiles } from "./HeroParts";
import type { FavFilters, FavSort, FavTile } from "../../lib/favorites";
import { NO_FAV_FILTERS } from "../../lib/favorites";
import { buildApplicationsSentence, buildFavoritesSentence, cardTitle } from "../../lib/greeting-cards";
import { iconOf } from "../icons/CardIcon";
import { groupOf, type AppTile, type MyView } from "./MyApplications";
import type { MyApplicationSummary } from "../../lib/candidature";
import { daysUntil } from "../../lib/dates";

const AllIcon = iconOf("favoris");
const SoonIcon = iconOf("limite");
const DraftIcon = iconOf("dossier");
const SentIcon = iconOf("candidature");
const OpenedIcon = iconOf("recherche");

// Carte d'accueil de « Mes AO » (02/01/2027, demande de Kevin), construite comme celles des autres onglets : salutation,
// phrase de résumé, puis les deux boutons Candidatures / Enregistrés, et les tuiles et filtres de la partie choisie.

export function MyTendersHero({
  view,
  onView,
  applications,
  appTile,
  onAppTile,
  firstName,
  stats,
  tile,
  onTile,
  filters,
  onFilters,
  options,
  shown,
  query,
  onClear,
  onClearQuery,
}: {
  view: MyView;
  onView: (view: MyView) => void;
  applications: MyApplicationSummary[] | null; // null : en chargement ou indisponible
  appTile: AppTile;
  onAppTile: (tile: AppTile) => void;
  firstName: string | null;
  stats: { total: number; soon: number; closed: number; nearestDays: number | null };
  tile: FavTile;
  onTile: (tile: FavTile) => void;
  filters: FavFilters;
  onFilters: (filters: FavFilters) => void;
  options: { sectors: string[]; regions: string[]; types: string[] };
  shown: number;
  query: string;
  onClear: () => void;
  onClearQuery: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { total, soon, closed, nearestDays } = stats;
  // Salutation et phrase écrites d'avance (lib/greeting-cards.ts) : les échéances passent avant l'ambiance.
  const hour = new Date().getHours();
  const title = cardTitle(firstName, hour);
  const apps = applications ?? [];
  const count = (group: AppTile) => apps.filter((a) => groupOf(a) === group).length;
  const drafts = count("draft");
  const lefts = apps.filter((a) => a.status === "draft").map((a) => daysUntil(a.deadlineAt)).filter((d): d is number => d !== null);
  const draftDays = lefts.length > 0 ? Math.min(...lefts) : null;
  const sentence =
    view === "enregistres"
      ? buildFavoritesSentence({ firstName, hour, total, soon, closed, nearestDays })
      : applications === null
        ? "Tes candidatures sur AOMakity, étape par étape."
        : buildApplicationsSentence({ drafts, submitted: count("submitted"), opened: count("opened"), draftDays });
  const views: Array<[MyView, string, number | null]> = [["candidatures", "Candidatures", applications ? apps.length : null], ["enregistres", "Enregistrés", total]];
  const set = <K extends keyof FavFilters>(key: K, value: FavFilters[K]) => onFilters({ ...filters, [key]: value });

  const SORT_LABELS: Record<FavSort, string> = { deadline: "Clôture proche", saved: "Enregistrés récemment", recent: "Plus récents" };
  const chips = [
    ...(filters.sector ? [{ key: "sector", label: filters.sector, onRemove: () => set("sector", "") }] : []),
    ...(filters.region ? [{ key: "region", label: filters.region, onRemove: () => set("region", "") }] : []),
    ...(filters.type ? [{ key: "type", label: filters.type, onRemove: () => set("type", "") }] : []),
    ...(tile ? [{ key: "tile", label: tile === "soon" ? "7 jours" : "Clôturés", onRemove: () => onTile(null) }] : []),
    ...(filters.sort !== NO_FAV_FILTERS.sort ? [{ key: "sort", label: SORT_LABELS[filters.sort], onRemove: () => set("sort", NO_FAV_FILTERS.sort) }] : []),
    ...(query ? [{ key: "query", label: `« ${query} »`, onRemove: onClearQuery }] : []),
  ];

  return (
    <section className={HERO_SECTION}>
      <div className="px-4 pb-3 pt-4 sm:px-5">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft">
          <CardIcon name="enregistre" className="h-5 w-5" /> Mes AO
        </p>
        <h1 className="mt-1 font-head text-[28px] font-bold leading-tight text-ink">{title}</h1>
        <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">{sentence}</p>
        <div className="mt-3 flex rounded-full border border-line bg-white p-1 sm:w-fit" role="group" aria-label="Partie affichée">
          {views.map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => onView(key)}
              className={`inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition sm:px-5 ${view === key ? "bg-lime text-[#16211a]" : "text-ink-soft hover:text-ink"}`}
            >
              {label}
              {n !== null && <span className="tabular-nums opacity-75">{n}</span>}
            </button>
          ))}
        </div>
      </div>

      {view === "candidatures" && apps.length > 0 && (
        <div className="px-4 pb-4 sm:px-5">
          <HeroTiles
            tiles={[
              { key: "draft", icon: DraftIcon, value: drafts, label: "à compléter", short: "à compléter", active: appTile === "draft", urgent: draftDays !== null && draftDays <= 3, onClick: () => onAppTile(appTile === "draft" ? null : "draft") },
              { key: "submitted", icon: SentIcon, value: count("submitted"), label: count("submitted") > 1 ? "déposées" : "déposée", short: count("submitted") > 1 ? "déposées" : "déposée", active: appTile === "submitted", urgent: false, onClick: () => onAppTile(appTile === "submitted" ? null : "submitted") },
              { key: "opened", icon: OpenedIcon, value: count("opened"), label: count("opened") > 1 ? "dossiers ouverts" : "dossier ouvert", short: count("opened") > 1 ? "ouverts" : "ouvert", active: appTile === "opened", urgent: false, onClick: () => onAppTile(appTile === "opened" ? null : "opened") },
            ]}
          />
        </div>
      )}

      {view === "enregistres" && total > 0 && (
        <div className="px-4 pb-4 sm:px-5">
          <HeroTiles
            tiles={[
              { key: "all", icon: AllIcon, value: total, label: "enregistrés", short: "enregistrés", active: tile === null, urgent: false, onClick: () => onTile(null) },
              { key: "soon", icon: SoonIcon, value: soon, label: "se terminent dans 7 jours", short: "7 jours", active: tile === "soon", urgent: soon > 0, onClick: () => onTile(tile === "soon" ? null : "soon") },
              { key: "closed", icon: Archive, value: closed, label: "clôturés", short: "clôturés", active: tile === "closed", urgent: false, onClick: () => onTile(tile === "closed" ? null : "closed") },
            ]}
          />

          {/* Téléphone : « Filtres » et « Trier » sur la même ligne, les trois menus s'ouvrent dessous (comme les autres écrans). */}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3 sm:flex-nowrap sm:justify-between">
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              className="order-1 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-ink sm:hidden"
            >
              <CardIcon name="filtres" className="h-5 w-5" />
              Filtres{[filters.sector, filters.region, filters.type].filter(Boolean).length > 0 && ` (${[filters.sector, filters.region, filters.type].filter(Boolean).length})`}
            </button>
            <div className={`${open ? "" : "hidden sm:block"} order-3 min-w-0 basis-full sm:order-1 sm:flex-1 sm:basis-auto`}>
              <div className="grid grid-cols-3 gap-2">
                <Dropdown label="Secteur" placeholder="Secteur" clearLabel="Tous" value={filters.sector} onChange={(v) => set("sector", v)} options={options.sectors.map((v) => ({ value: v, label: v }))} />
                <Dropdown label="Région" placeholder="Région" clearLabel="Toutes" value={filters.region} onChange={(v) => set("region", v)} options={options.regions.map((v) => ({ value: v, label: v }))} />
                <Dropdown label="Type de marché" placeholder="Type" clearLabel="Tous" value={filters.type} onChange={(v) => set("type", v)} options={options.types.map((v) => ({ value: v, label: v }))} />
              </div>
            </div>
            <div className="order-2 ml-auto flex items-center gap-1 sm:ml-0">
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

          <ActiveFilters chips={chips} onClear={onClear} summary={`${shown} ${shown > 1 ? "favoris affichés" : "favori affiché"}`} />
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
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-lime"><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span>
                <span className="block text-[15px] font-bold text-ink">{index + 1}. {step.title}</span>
                <span className="block text-sm text-ink-soft">{step.text}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={onBrowse} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-lime px-5 text-sm font-bold text-darker hover:opacity-90">
          Parcourir les appels d'offres
        </button>
        <button type="button" onClick={onSources} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-line px-4 text-sm font-semibold text-ink hover:border-lime">
          <Rss className="h-4 w-4 text-lime" aria-hidden="true" /> Mes sources
        </button>
      </div>
    </section>
  );
}
