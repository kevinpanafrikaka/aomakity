import { REGIONS, SECTORS } from "../../lib/profileOptions";

export interface FeedFilters {
  sector: string;
  region: string;
  type: string;
  deadline: "" | "7" | "30";
  sort: "auto" | "recent" | "deadline" | "popular"; // auto = recommandés dans « Pour toi », récents ailleurs
}

export const NO_FILTERS: FeedFilters = { sector: "", region: "", type: "", deadline: "", sort: "auto" };

const TYPES = ["Fournitures", "Travaux", "Services", "Consultance"];

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: React.ReactNode }) {
  return (
    <label className="min-w-0 shrink-0 sm:shrink">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`h-10 w-full cursor-pointer truncate rounded-full border px-2.5 text-sm font-semibold focus:outline-2 focus:outline-lime ${
          value ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-soft"
        }`}
      >
        {children}
      </select>
    </label>
  );
}

export default function FilterBar({ filters, onChange }: { filters: FeedFilters; onChange: (filters: FeedFilters) => void }) {
  const set = <K extends keyof FeedFilters>(key: K, value: FeedFilters[K]) => onChange({ ...filters, [key]: value });
  const active = filters.sector || filters.region || filters.type || filters.deadline || filters.sort !== "auto";
  return (
    <div className="-mx-3 grid auto-cols-[150px] grid-flow-col items-center gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:auto-cols-fr sm:overflow-visible sm:px-0" role="group" aria-label="Filtres">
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
      <Select label="Trier par" value={filters.sort === "auto" ? "" : filters.sort} onChange={(v) => set("sort", (v || "auto") as FeedFilters["sort"])}>
        <option value="">Pertinence</option>
        <option value="recent">Récents</option>
        <option value="deadline">Clôture proche</option>
        <option value="popular">Populaires</option>
      </Select>
      {active && (
        <button type="button" onClick={() => onChange(NO_FILTERS)} className="h-10 shrink-0 cursor-pointer px-2 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime">
          Effacer
        </button>
      )}
    </div>
  );
}
