import { CardIcon } from "../icons/CardIcon";
import { useState, type ReactNode } from "react";
import { REGIONS, SECTORS } from "../../lib/profileOptions";
import Dropdown from "./Dropdown";

export interface FeedFilters {
  sector: string;
  region: string;
  type: string;
  deadline: "" | "7" | "30" | "closed"; // "closed" = voir aussi les AO clôturés (masqués par défaut)
  published: "" | "today";
  sort: "auto" | "recent" | "deadline" | "popular"; // auto = pertinence dans « Pour toi », récents ailleurs
}

export const NO_FILTERS: FeedFilters = { sector: "", region: "", type: "", deadline: "", published: "", sort: "auto" };

const TYPES = ["Fournitures", "Travaux", "Services", "Consultance"];

// Filtres (« Affiner ») et tri (« Trier ») séparés, sur deux styles différents. Sur mobile, les filtres se replient
// derrière un bouton qui indique combien sont actifs.
export default function FilterBar({ filters, onChange, noRelevance = false, action }: { filters: FeedFilters; onChange: (filters: FeedFilters) => void; noRelevance?: boolean; action?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const set = <K extends keyof FeedFilters>(key: K, value: FeedFilters[K]) => onChange({ ...filters, [key]: value });
  const activeCount = [filters.sector, filters.region, filters.type, filters.deadline, filters.published].filter(Boolean).length;

  // Mobile : le bouton « Filtres » et « Trier » sont sur la même ligne, la grille des filtres s'ouvre en dessous ; à partir de
  // sm, les filtres sont en ligne et « Trier » reste à droite (l'ordre visuel change avec `order`, pas l'ordre de lecture).
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-2 sm:flex-nowrap sm:justify-between" role="group" aria-label="Filtres et tri">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="order-1 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-ink sm:hidden"
      >
        <CardIcon name="filtres" className="h-5 w-5" />
        Filtres{activeCount > 0 && ` (${activeCount})`}
      </button>

      <div className={`${open ? "" : "hidden sm:block"} order-3 min-w-0 basis-full sm:order-1 sm:flex-1 sm:basis-auto`}>
        <div className={`${open ? "grid" : "hidden"} grid-cols-2 gap-2 sm:grid sm:grid-cols-[1.5fr_1fr_1fr_1fr]`}>
          <Dropdown label="Secteur" placeholder="Secteur" clearLabel="Tous" value={filters.sector} onChange={(v) => set("sector", v)} options={SECTORS.map((v) => ({ value: v, label: v }))} />
          <Dropdown label="Région" placeholder="Région" clearLabel="Toutes" value={filters.region} onChange={(v) => set("region", v)} options={REGIONS.map((v) => ({ value: v, label: v }))} />
          <Dropdown label="Type de marché" placeholder="Type" clearLabel="Tous" value={filters.type} onChange={(v) => set("type", v)} options={TYPES.map((v) => ({ value: v, label: v }))} />
          <Dropdown
            label="Échéance"
            placeholder="Échéance"
            clearLabel="Toutes"
            value={filters.deadline}
            onChange={(v) => set("deadline", v as FeedFilters["deadline"])}
            options={[
              { value: "7", label: "Dans 7 jours" },
              { value: "30", label: "Dans 30 jours" },
              { value: "closed", label: "Avec clôturés" },
            ]}
          />
        </div>
      </div>

      {action && <div className="order-1 shrink-0 sm:order-2">{action}</div>}

      <div className="order-2 ml-auto flex items-center gap-1 sm:order-3 sm:ml-0">
        {/* Avec un bouton de plus sur la ligne, le mot « Trier » n'a plus la place ; le menu garde son nom accessible. */}
        {!action && <span className="text-sm font-semibold text-ink-soft">Trier</span>}
        <Dropdown
          label="Trier par"
          placeholder={noRelevance ? "Plus récents" : "Pertinence"}
          variant="plain"
          align="right"
          value={filters.sort}
          onChange={(v) => set("sort", (v || "auto") as FeedFilters["sort"])}
          options={[
            ...(noRelevance ? [] : [{ value: "auto", label: "Pertinence" }]),
            { value: "recent", label: "Plus récents" },
            { value: "deadline", label: "Clôture proche" },
            { value: "popular", label: "Populaires" },
          ]}
        />
      </div>
    </div>
  );
}
