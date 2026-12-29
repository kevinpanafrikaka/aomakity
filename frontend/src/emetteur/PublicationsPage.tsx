import { useState } from "react";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { tenderState, type TenderState } from "../lib/issuer";
import { useIssuerSpace } from "./context";
import { BTN, Empty, TenderCards } from "./ui";

// Ordre choisi par Kevin (29/12/2026). La pastille reprend la couleur de l'étiquette posée sur les cartes.
const FILTERS: { label: string; state: TenderState | null; dot?: string }[] = [
  { label: "Tous", state: null },
  { label: "Attribués", state: "Attribué", dot: "bg-[#4a7bc8]" },
  { label: "À évaluer", state: "À évaluer", dot: "bg-[#e0a100]" },
  { label: "En cours", state: "En cours", dot: "bg-[#7cb342]" },
  { label: "Brouillons", state: "Brouillon", dot: "bg-[#98a096]" },
];

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function PublicationsPage() {
  const { tenders, query } = useIssuerSpace();
  const [filter, setFilter] = useState<TenderState | null>(null);
  const needle = normalize(query.trim());
  const found = tenders.filter((t) => !needle || normalize(`${t.title} ${t.reference ?? ""}`).includes(needle));
  const shown = found.filter((t) => !filter || tenderState(t) === filter);

  return (
    <>
      <div className="flex flex-col-reverse gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Téléphone (demande de Kevin) : « Tous » seul sur sa ligne, puis deux par deux, sans défilement latéral. */}
        <div role="group" aria-label="Filtrer par statut" className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-white p-1 text-sm font-bold sm:inline-flex sm:self-start lg:self-auto">
          {FILTERS.map(({ label, state, dot }, index) => {
            const on = filter === state;
            const count = state ? found.filter((t) => tenderState(t) === state).length : found.length;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(state)}
                className={`flex min-h-10 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 transition ${index === 0 ? "col-span-2" : ""} ${on ? "bg-[#16211a] text-[#ffffff] dark:bg-lime dark:text-[#16211a]" : "text-ink-soft hover:bg-surface hover:text-ink"}`}
              >
                {dot && <span className={`h-2 w-2 shrink-0 rounded-full ${dot} ${on ? "ring-2 ring-[#ffffff]/70" : ""}`} aria-hidden="true" />}
                {label}
                <span className={`min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs tabular-nums ${on ? "bg-[#ffffff]/20 dark:bg-[#16211a]/15" : "bg-surface"} ${!on && count === 0 ? "opacity-50" : ""}`}>{count}</span>
              </button>
            );
          })}
        </div>
        <Link to="/app/emetteur/publier" className={BTN}>
          <Plus className="h-5 w-5" aria-hidden="true" /> Créer un AO
        </Link>
      </div>
      <div className="mt-6">
        {shown.length > 0 ? (
          <TenderCards tenders={shown} />
        ) : (
          <Empty title={needle ? "Aucun résultat" : filter ? "Rien dans cette catégorie" : "Aucune publication"} />
        )}
      </div>
    </>
  );
}
