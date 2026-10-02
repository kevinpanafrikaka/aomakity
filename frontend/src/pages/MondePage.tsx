import { Store } from "lucide-react";
import { useLocation } from "react-router-dom";
import { Landmark, ArrowRight } from "lucide-react";
import WorldHero from "../components/app/WorldHero";
import { useWorldData } from "../lib/useWorldData";
import { type WorldView } from "../components/app/WorldHeader";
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

export function MondePage({ query, firstName }: { onMySources: () => void; query: string; firstName: string | null }) {
  const last = useLocation().pathname.split("/").filter(Boolean)[2];
  const view: Exclude<WorldView, "mes-sources"> = last === "sources" || last === "acheteurs" || last === "entreprises" ? last : "accueil";
  const data = useWorldData();
  if (last === "projets") return <ProjetsPage query={query} />;

  return (
    <div className="pb-6">
      <WorldHero view={view} data={data} firstName={firstName} />
      {view === "accueil" && data.projects && data.projects.total > 0 && (
        <a href="/app/monde/projets" className="group mb-4 flex items-center gap-3 rounded-xl border border-line bg-white p-4 hover:border-lime">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-lime/15 text-[#4f7a22]">
            <Landmark className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 text-[15px] text-ink-soft">
            <strong className="text-ink">Projets à venir</strong> : {data.projects.total} projets de l'ONU et des grands bailleurs en Guinée.
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-ink-soft group-hover:text-ink" aria-hidden="true" />
        </a>
      )}
      {(view === "accueil" || view === "sources") && <SourcesListPage hideTitle query={query} preloaded={data.sources} />}
      {view === "acheteurs" && <BuyersListPage hideTitle query={query} preloaded={data.buyers} />}
      {view === "entreprises" && <EntreprisesSoon />}
    </div>
  );
}
