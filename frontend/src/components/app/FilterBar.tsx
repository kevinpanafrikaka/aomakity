import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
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
export default function FilterBar({ filters, onChange }: { filters: FeedFilters; onChange: (filters: FeedFilters) => void }) {
  const [open, setOpen] = useState(false);
  const set = <K extends keyof FeedFilters>(key: K, value: FeedFilters[K]) => onChange({ ...filters, [key]: value });
  const activeCount = [filters.sector, filters.region, filters.type, filters.deadline, filters.published].filter(Boolean).length;

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" role="group" aria-label="Filtres et tri">
      <div className="min-w-0 sm:flex-1">
        <div className="flex items-center gap-2 sm:hidden">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-ink"
          >
            <SlidersHorizontal className="h-4 w-4 text-lime" aria-hidden="true" />
            Filtres{activeCount > 0 && ` (${activeCount})`}
          </button>
        </div>
        <div className={`${open ? "grid" : "hidden"} mt-2 grid-cols-2 gap-2 sm:mt-0 sm:grid sm:grid-cols-[1.5fr_1fr_1fr_1fr]`}>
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

      <div className="flex items-center gap-1 sm:self-end">
        <span className="text-sm font-semibold text-ink-soft">Trier</span>
        <Dropdown
          label="Trier par"
          placeholder="Pertinence"
          variant="plain"
          align="right"
          value={filters.sort}
          onChange={(v) => set("sort", (v || "auto") as FeedFilters["sort"])}
          options={[
            { value: "auto", label: "Pertinence" },
            { value: "recent", label: "Plus récents" },
            { value: "deadline", label: "Clôture proche" },
            { value: "popular", label: "Populaires" },
          ]}
        />
      </div>
    </div>
  );
}
