import type { ComponentType } from "react";
import { X } from "../icons/ControlIcons";
import type { FeedFilters } from "./FilterBar";
import { NO_FILTERS } from "./FilterBar";

// Éléments communs des cartes d'en-tête (Appels d'offres, Mes sources, Favoris), 30/09/2026.

// Fond de la carte : un dégradé vert clair qui se fond dans le blanc, d'un seul tenant (plus de coupure avant les tuiles).
export const HERO_SECTION =
  "mt-4 rounded-xl border border-line bg-gradient-to-b from-[#eef6e0] via-white via-55% to-white dark:from-[#1b2a1a] dark:via-darker dark:to-darker";

export interface HeroTile {
  key: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  value: number | undefined;
  valueText?: string; // remplace le nombre (ex. « Bientôt »)
  label: string; // libellé complet (ordinateur)
  short: string; // libellé court (téléphone)
  active: boolean;
  urgent: boolean;
  onClick: () => void;
  info?: boolean; // simple information : pas cliquable
}

// Téléphone : pastilles compactes sur une ligne (défilement sur le côté si besoin). Ordinateur : trois tuiles avec icône.
// Grille adaptée au nombre de tuiles (09/10/2026, AOM Projets n'en a plus qu'une) plutôt que figée à 3, pour qu'une
// liste plus courte s'étale sur toute la largeur au lieu de laisser des cases vides.
export function HeroTiles({ tiles }: { tiles: HeroTile[] }) {
  const cols = Math.min(3, Math.max(1, tiles.length));
  return (
    <div className={`grid gap-2 ${cols === 1 ? "grid-cols-1" : cols === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
      {tiles.map((tile) => {
        const Icon = tile.icon;
        const base = "inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full border px-2 py-1 text-left max-[380px]:flex-col max-[380px]:gap-0 max-[380px]:rounded-xl sm:justify-start sm:gap-2 sm:rounded-lg sm:px-2.5 sm:py-2";
        const inner = (
          <>
            <span className={`font-head text-base font-bold leading-none sm:text-xl ${tile.urgent ? "text-red-700" : "text-ink"}`}>{tile.valueText ?? tile.value ?? "–"}</span>
            <span className="min-w-0 truncate text-[12px] font-semibold leading-tight text-ink-soft max-[380px]:text-[11px] sm:text-xs">
              <span className="sm:hidden">{tile.short}</span>
              <span className="hidden sm:inline">{tile.label}</span>
            </span>
            <Icon className={`ml-auto hidden h-4 w-4 shrink-0 sm:block ${tile.urgent ? "text-red-500" : "text-lime"}`} aria-hidden="true" />
          </>
        );
        if (tile.info) {
          return (
            <div key={tile.key} className={`${base} border-line bg-surface`}>
              {inner}
            </div>
          );
        }
        return (
          <button
            key={tile.key}
            type="button"
            onClick={tile.onClick}
            aria-pressed={tile.active}
            className={`${base} cursor-pointer bg-white transition hover:border-lime ${tile.active ? "border-lime ring-2 ring-lime/30" : tile.urgent ? "border-red-200" : "border-line"}`}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );
}

export interface FilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

// Filtres appliqués, en petites pastilles qu'on retire d'un tap (remplace la ligne « N résultats · Tout effacer »).
export function ActiveFilters({ chips, onClear, summary }: { chips: FilterChip[]; onClear: () => void; summary: string }) {
  if (chips.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filtres appliqués">
      <span className="sr-only" aria-live="polite">{summary}</span>
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.onRemove}
          aria-label={`Retirer le filtre ${chip.label}`}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full bg-[#eef6e0] pl-3 pr-2 text-sm font-semibold text-ink hover:bg-[#e1efcb] dark:bg-lime/15 dark:hover:bg-lime/25"
        >
          {chip.label}
          <X className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
        </button>
      ))}
      {chips.length > 1 && (
        <button type="button" onClick={onClear} className="inline-flex min-h-9 cursor-pointer items-center px-2 text-sm font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline">
          Tout effacer
        </button>
      )}
    </div>
  );
}

const DEADLINE_LABELS: Record<string, string> = { "7": "Dans 7 jours", "30": "Dans 30 jours", closed: "Avec clôturés" };
const SORT_LABELS: Record<string, string> = { recent: "Plus récents", deadline: "Clôture proche", popular: "Populaires" };

// Pastilles des filtres du fil (secteur, région, type, échéance, publication, tri).
export function feedFilterChips(filters: FeedFilters, onChange: (filters: FeedFilters) => void): FilterChip[] {
  const chips: FilterChip[] = [];
  const add = (key: keyof FeedFilters, label: string) => chips.push({ key, label, onRemove: () => onChange({ ...filters, [key]: NO_FILTERS[key] }) });
  if (filters.sector) add("sector", filters.sector);
  if (filters.region) add("region", filters.region);
  if (filters.type) add("type", filters.type);
  if (filters.deadline) add("deadline", DEADLINE_LABELS[filters.deadline] ?? filters.deadline);
  if (filters.published === "today") add("published", "Publiés aujourd'hui");
  if (filters.sort !== "auto") add("sort", SORT_LABELS[filters.sort] ?? filters.sort);
  return chips;
}
