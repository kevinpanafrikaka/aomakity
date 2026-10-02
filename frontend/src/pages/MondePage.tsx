import { Store } from "lucide-react";
import { useLocation } from "react-router-dom";
import WorldHome from "../components/app/WorldHome";
import WorldHero from "../components/app/WorldHero";
import { useWorldData } from "../lib/useWorldData";
import WorldHeader, { type WorldView } from "../components/app/WorldHeader";
import { BuyersListPage } from "./AcheteursPage";
import ProjetsPage from "./ProjetsPage";
import { SourcesListPage } from "./SourcesPage";

// AOMakity World (01/10/2026, demande de Kevin) : l'annuaire du marché guinéen au même endroit : « Mes sources » (le fil des sources suivies, qui reste
// dans l'accueil), les sources qui publient, les émetteurs qui lancent les appels d'offres et (bientôt) les entreprises qui les remportent.
// Les fiches entreprise attendent la validation de la liste (docs/entreprises.md).
function EntreprisesSoon() {
  return (
    <div className="mt-6 rounded-xl border border-dashed border-line bg-white p-6 text-center">
      <Store className="mx-auto h-8 w-8 text-lime" aria-hidden="true" />
      <p className="mt-3 text-base font-bold text-ink">Les fiches des entreprises arrivent bientôt</p>
      <p className="mx-auto mt-1.5 max-w-md text-[15px] leading-relaxed text-ink-soft">
        Elles rassembleront les marchés remportés par chaque entreprise, tels que publiés dans les avis d'attribution. Chaque fiche sera vérifiée avant d'apparaître ici.
      </p>
    </div>
  );
}

export function MondePage({ onMySources, query, firstName }: { onMySources: () => void; query: string; firstName: string | null }) {
  const last = useLocation().pathname.split("/").filter(Boolean)[2];
  const view: Exclude<WorldView, "mes-sources"> = last === "sources" || last === "acheteurs" || last === "entreprises" ? last : "accueil";
  const data = useWorldData();
  if (last === "projets") return <ProjetsPage query={query} />;

  return (
    <div className="pb-6">
      {view === "accueil" ? <WorldHero data={data} firstName={firstName} /> : <WorldHeader active={view} onMySources={onMySources} />}
      {view === "accueil" && <WorldHome query={query} data={data} />}
      {view === "sources" && <SourcesListPage hideTitle query={query} />}
      {view === "acheteurs" && <BuyersListPage hideTitle query={query} />}
      {view === "entreprises" && <EntreprisesSoon />}
    </div>
  );
}
