import { WorldNav } from "./WorldHeader";
import { WorldSearchBox } from "./WorldHome";
import type { WorldData } from "../../lib/useWorldData";

// Carte d'accueil d'AOMakity World (02/10/2026, deuxième version : Kevin garde le dessin du globe, l'interface est épurée) :
// titre, une phrase, les trois boutons et la recherche. Les chiffres, suggestions et liens vivent dans le reste de la page.
export default function WorldHero({ query, onQuery }: { data?: WorldData; query: string; onQuery: (q: string) => void }) {
  return (
    <section className="relative mb-4 overflow-hidden rounded-xl border border-line bg-gradient-to-br from-[#dcecc2] via-[#f3f9ea] via-50% to-white p-5 shadow-[0_1px_2px_rgba(22,33,26,0.04)] sm:p-7">
      <svg aria-hidden="true" className="pointer-events-none absolute -right-14 -top-14 h-60 w-60 text-lime/50 sm:-right-8 sm:-top-12 sm:h-80 sm:w-80" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="1.2">
        <circle cx="100" cy="100" r="95" />
        <circle cx="100" cy="100" r="70" />
        <circle cx="100" cy="100" r="45" />
        <ellipse cx="100" cy="100" rx="95" ry="38" />
        <ellipse cx="100" cy="100" rx="38" ry="95" />
      </svg>
      <div className="relative">
        <h1 className="font-head text-3xl font-bold leading-tight text-ink sm:text-4xl"><a href="/app/monde">AOMakity World</a></h1>
        <p className="mt-2 max-w-md text-[15px] leading-relaxed text-ink-soft sm:text-base">
          Qui publie, qui lance, qui remporte : le marché guinéen au même endroit.
        </p>
        <WorldNav active="accueil" />
        <WorldSearchBox query={query} onChange={onQuery} />
      </div>
    </section>
  );
}
