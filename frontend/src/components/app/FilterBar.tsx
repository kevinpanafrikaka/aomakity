import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { REGIONS, SECTORS } from "../../lib/profileOptions";

export interface FeedFilters {
  sector: string;
  region: string;
  type: string;
  deadline: "" | "7" | "30";
  published: "" | "today";
  sort: "auto" | "recent" | "deadline" | "popular"; // auto = pertinence dans « Pour toi », récents ailleurs
}

export const NO_FILTERS: FeedFilters = { sector: "", region: "", type: "", deadline: "", published: "", sort: "auto" };

const TYPES = ["Fournitures", "Travaux", "Services", "Consultance"];

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: React.ReactNode }) {
  return (
    <label className="min-w-0">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`h-10 w-full cursor-pointer truncate rounded-lg border px-2.5 text-sm font-semibold focus:outline-2 focus:outline-lime ${
          value ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-soft"
        }`}
      >
        {children}
      </select>
    </label>
  );
}

// Filtres (« Affiner ») et tri (« Trier ») séparés, sur deux styles différents. Sur mobile, les filtres se replient
// derrière un bouton qui indique combien sont actifs.
export default function FilterBar({ filters, onChange }: { filters: FeedFilters; onChange: (filters: FeedFilters) => void }) {
  const [open, setOpen] = useState(false);
  const set = <K extends keyof FeedFilters>(key: K, value: FeedFilters[K]) => onChange({ ...filters, [key]: value });
  const activeCount = [filters.sector, filters.region, filters.type, filters.deadline, filters.published].filter(Boolean).length;
  const anyActive = activeCount > 0 || filters.sort !== "auto";

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" role="group" aria-label="Filtres et tri">
      <div className="min-w-0 sm:flex-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-ink sm:hidden"
          >
            <SlidersHorizontal className="h-4 w-4 text-lime" aria-hidden="true" />
            Filtres{activeCount > 0 && ` (${activeCount})`}
          </button>
          <span className="hidden text-sm font-semibold text-ink-soft sm:inline">Affiner</span>
          {anyActive && (
            <button type="button" onClick={() => onChange(NO_FILTERS)} className="ml-auto min-h-10 cursor-pointer px-2 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime sm:ml-1">
              Tout effacer
            </button>
          )}
        </div>
        <div className={`${open ? "grid" : "hidden"} mt-2 grid-cols-2 gap-2 sm:mt-2 sm:grid sm:grid-cols-4`}>
          <Select label="Secteur" value={filters.sector} onChange={(v) => set("sector", v)}>
            <option value="">Secteur</option>
            {SECTORS.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
          <Select label="Région" value={filters.region} onChange={(v) => set("region", v)}>
            <option value="">Région</option>
            {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
          <Select label="Type de marché" value={filters.type} onChange={(v) => set("type", v)}>
            <option value="">Type</option>
            {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
          <Select label="Échéance" value={filters.deadline} onChange={(v) => set("deadline", v as FeedFilters["deadline"])}>
            <option value="">Échéance</option>
            <option value="7">Dans 7 jours</option>
            <option value="30">Dans 30 jours</option>
          </Select>
        </div>
      </div>

      <label className="flex items-center gap-2 sm:self-end">
        <span className="text-sm font-semibold text-ink-soft">Trier</span>
        <select
          value={filters.sort === "auto" ? "" : filters.sort}
          onChange={(event) => set("sort", (event.target.value || "auto") as FeedFilters["sort"])}
          aria-label="Trier par"
          className="h-10 cursor-pointer rounded-lg bg-transparent px-1 text-sm font-bold text-ink focus:outline-2 focus:outline-lime"
        >
          <option value="">Pertinence</option>
          <option value="recent">Récents</option>
          <option value="deadline">Clôture proche</option>
          <option value="popular">Populaires</option>
        </select>
      </label>
    </div>
  );
}
