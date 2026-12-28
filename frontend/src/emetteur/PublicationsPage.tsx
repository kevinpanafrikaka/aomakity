import { useState } from "react";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { tenderState, type TenderState } from "../lib/issuer";
import { useIssuerSpace } from "./context";
import { BTN, Empty, TenderCards } from "./ui";

const FILTERS: { label: string; state: TenderState | null }[] = [
  { label: "Tous", state: null },
  { label: "Brouillons", state: "Brouillon" },
  { label: "En cours", state: "En cours" },
  { label: "À évaluer", state: "À évaluer" },
  { label: "Attribués", state: "Attribué" },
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
        <div role="group" aria-label="Filtrer par statut" className="grid grid-cols-2 gap-2 text-sm font-bold sm:flex">
          {FILTERS.map(({ label, state }, index) => {
            const on = filter === state;
            const count = state ? found.filter((t) => tenderState(t) === state).length : found.length;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(state)}
                className={`min-h-11 cursor-pointer rounded-lg border px-4 transition ${index === 0 ? "col-span-2" : ""} ${on ? "border-[#16211a] bg-[#16211a] text-[#ffffff] dark:border-lime" : "border-line bg-white text-ink hover:border-lime"}`}
              >
                {label} <span className="opacity-60">{count}</span>
              </button>
            );
          })}
        </div>
        <Link to="/app/emetteur/publier" className={BTN}>
          <Plus className="h-5 w-5" aria-hidden="true" /> Publier un AO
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
