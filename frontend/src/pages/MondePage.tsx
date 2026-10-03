import { useLocation } from "react-router-dom";
import WorldHero from "../components/app/WorldHero";
import { useWorldData } from "../lib/useWorldData";
import { type WorldView } from "../components/app/WorldHeader";
import { BuyersListPage } from "./AcheteursPage";
import { FirmsListPage } from "./EntreprisesPage";
import { Navigate } from "react-router-dom";
import { SourcesListPage } from "./SourcesPage";

// AOMakity World (01/10/2026, demande de Kevin) : l'annuaire du marché guinéen au même endroit : « Mes sources » (le fil des sources suivies, qui reste
// dans l'accueil), les sources qui publient, les émetteurs qui lancent les appels d'offres et les entreprises qui les remportent.
export function MondePage({ query, firstName }: { onMySources: () => void; query: string; firstName: string | null }) {
  const last = useLocation().pathname.split("/").filter(Boolean)[2];
  const view: Exclude<WorldView, "mes-sources"> = last === "sources" || last === "acheteurs" || last === "entreprises" ? last : "accueil";
  const data = useWorldData();
  if (last === "projets") return <Navigate to="/app/projets" replace />;

  return (
    <div className="pb-6">
      <WorldHero view={view} data={data} firstName={firstName} />
      {(view === "accueil" || view === "sources") && <SourcesListPage hideTitle query={query} preloaded={data.sources} />}
      {view === "acheteurs" && <BuyersListPage hideTitle query={query} preloaded={data.buyers} />}
      {view === "entreprises" && <FirmsListPage hideTitle query={query} preloaded={data.firms} />}
    </div>
  );
}
