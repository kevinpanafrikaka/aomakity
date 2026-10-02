import { Globe } from "lucide-react";
import { WorldNav } from "./WorldHeader";
import { WorldSearchBox } from "./WorldHome";
import type { WorldData } from "../../lib/useWorldData";

// Carte d'accueil d'AOMakity World (02/10/2026, refonte demandée par Kevin) : emblème, accroche, trois chiffres vivants,
// les trois boutons (Sources, Émetteurs, Entreprises), la recherche et des suggestions tirées des données réelles.
function Stat({ value, label, href }: { value: number | null; label: string; href: string }) {
  return (
    <a href={href} className="rounded-xl border border-line/80 bg-white/80 px-3 py-2.5 text-center backdrop-blur hover:border-lime">
      <span className="block font-head text-2xl font-bold leading-none text-ink">{value === null ? "–" : value}</span>
      <span className="mt-1 block text-xs font-semibold text-ink-soft sm:text-[13px]">{label}</span>
    </a>
  );
}

export default function WorldHero({ data, query, onQuery }: { data: WorldData; query: string; onQuery: (q: string) => void }) {
  const { sources, buyers, projects } = data;
  const openCount = buyers ? buyers.reduce((n, b) => n + b.open_count, 0) : null;
  const suggestions = [
    ...[...(sources ?? [])].sort((a, b) => b.tender_count - a.tender_count).slice(0, 3).map((s) => s.name),
    ...(buyers ?? []).slice(0, 2).map((b) => b.name),
  ];
  return (
    <section className="relative mb-4 overflow-hidden rounded-xl border border-line bg-gradient-to-br from-[#dcecc2] via-[#f3f9ea] via-45% to-white p-4 shadow-[0_1px_2px_rgba(22,33,26,0.04)] sm:p-6">
      <svg aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 text-lime/40 sm:-right-10 sm:-top-10 sm:h-72 sm:w-72" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="1.2">
        <circle cx="100" cy="100" r="95" />
        <circle cx="100" cy="100" r="70" />
        <circle cx="100" cy="100" r="45" />
        <ellipse cx="100" cy="100" rx="95" ry="38" />
        <ellipse cx="100" cy="100" rx="38" ry="95" />
      </svg>
      <div className="relative">
        <div className="flex items-center gap-3.5">
          <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-ink text-lime shadow-md">
            <Globe className="h-8 w-8" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-[#4f7a22]">Annuaire du marché guinéen</p>
            <h1 className="font-head text-3xl font-bold leading-tight text-ink sm:text-4xl"><a href="/app/monde">AOMakity World</a></h1>
          </div>
        </div>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-base">
          Qui publie, qui lance, qui remporte : retrouve en un seul endroit les organismes derrière chaque appel d'offres en Guinée.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          <Stat value={sources ? sources.length : null} label="sources" href="/app/monde/sources" />
          <Stat value={buyers ? buyers.length : null} label="émetteurs" href="/app/monde/acheteurs" />
          <Stat value={openCount} label="AO ouverts" href="/app/monde/acheteurs" />
        </div>
        <WorldNav active="accueil" />
        <WorldSearchBox query={query} onChange={onQuery} />
        {!query && suggestions.length > 0 && (
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Suggestions de recherche">
            <span className="shrink-0 self-center text-xs font-semibold text-ink-soft">Essaie :</span>
            {suggestions.map((name) => (
              <button key={name} type="button" onClick={() => onQuery(name)} className="shrink-0 cursor-pointer rounded-full border border-line bg-white px-3 py-1.5 text-sm font-semibold text-ink hover:border-lime">
                {name}
              </button>
            ))}
          </div>
        )}
        {projects && projects.total > 0 && (
          <a href="/app/monde/projets" className="mt-3 inline-flex text-sm font-bold text-[#4f7a22] hover:underline">
            {projects.total} projets à venir de l'ONU et des bailleurs →
          </a>
        )}
      </div>
    </section>
  );
}
