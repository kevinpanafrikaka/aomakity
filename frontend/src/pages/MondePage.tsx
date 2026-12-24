import { useState } from "react";
import { useLocation } from "react-router-dom";
import WorldHero, { type WorldKindFilter } from "../components/app/WorldHero";
import { useWorldData } from "../lib/useWorldData";
import { type WorldView } from "../components/app/WorldHeader";
import { BuyersListPage, KIND_FILTERS as BUYER_KIND_FILTERS } from "./AcheteursPage";
import { FirmsListPage, FirmDetailPage, CATEGORY_FILTERS as FIRM_CATEGORY_FILTERS, ORIGIN_PILLS, type Category } from "./EntreprisesPage";
import { Navigate } from "react-router-dom";
import { Store } from "lucide-react";
import ComingSoon from "../components/app/ComingSoon";
import { SourcesListPage } from "./SourcesPage";
import type { BuyerProfile, CompaniesResult } from "../lib/api";

// AOMakity World (01/10/2026, demande de Kevin) : l'annuaire du marché guinéen au même endroit : « Mes sources » (le fil des sources suivies, qui reste
// dans l'accueil), les sources qui publient, les émetteurs qui lancent les appels d'offres et les entreprises qui les remportent.
export function MondePage({ query, firstName }: { onMySources: () => void; query: string; firstName: string | null }) {
  const segments = useLocation().pathname.split("/").filter(Boolean);
  const last = segments[2];
  // Fiche d'une entreprise (06/10/2026) : /app/monde/entreprises/<slug> — un 4e segment sous « entreprises », à
  // distinguer de la liste. Les gagnants d'AOM Awards doivent atterrir ici, pas sur une page à part (demande de Kevin).
  const firmSlug = last === "entreprises" ? segments[3] : undefined;
  const view: Exclude<WorldView, "mes-sources"> = last === "sources" || last === "acheteurs" || last === "entreprises" ? last : "accueil";
  const data = useWorldData();
  // Filtres des listes Émetteurs et Entreprises (04/10/2026, demande de Kevin) : intégrés à la carte d'en-tête
  // plutôt que redessinés sur chaque liste — l'état choisi vit ici, seul point commun aux deux. Entreprises a deux
  // filtres (origine puis type, même ordre que sur la page autonome) : les comptes du second dépendent du premier,
  // donc les deux remontent ensemble via onResult (réponse complète de /tenders/companies).
  const [buyerKind, setBuyerKind] = useState<BuyerProfile["kind"]>("public");
  const [firmOrigin, setFirmOrigin] = useState<"nationale" | "internationale">("nationale");
  // « Privés » (value "entreprise") est le type par défaut, que l'origine soit Nationales ou Internationales
  // (05/10/2026, demande de Kevin) — remis à ce défaut à chaque changement d'origine, voir firmOriginFilter.onChange.
  const [firmKind, setFirmKind] = useState<Category | "">("entreprise");
  const [firmResult, setFirmResult] = useState<CompaniesResult | null>(null);
  if (last === "projets") return <Navigate to="/app/projets" replace />;
  if (firmSlug) return <FirmDetailPage slug={firmSlug} />;

  const buyerKindFilter: WorldKindFilter = {
    active: buyerKind,
    onChange: (v) => setBuyerKind(v as BuyerProfile["kind"]),
    options: BUYER_KIND_FILTERS.map(([value, label]) => ({
      value,
      label,
      count: (data.buyers ?? []).filter((b) => b.kind === value).length,
    })),
  };
  const firmOriginFilter: WorldKindFilter = {
    active: firmOrigin,
    onChange: (v) => {
      setFirmOrigin(v as "nationale" | "internationale");
      setFirmKind("entreprise"); // « Privés » redevient le défaut à chaque changement d'origine
    },
    options: ORIGIN_PILLS.map(([value, label]) => ({ value, label, count: firmResult?.counts[value] ?? 0 })),
  };
  const firmKindFilter: WorldKindFilter = {
    active: firmKind,
    // Un second tap sur la puce active la retire (FirmsListPage sait afficher « tous les types », contrairement
    // à BuyersListPage qui exige toujours un type choisi — voir son propre bouton plus haut).
    onChange: (v) => setFirmKind(firmKind === v ? "" : (v as Category)),
    options: FIRM_CATEGORY_FILTERS.map(([value, label]) => ({
      value,
      label,
      count: firmResult?.kinds.find((k) => k.kind === value)?.n ?? 0,
    })),
  };

  return (
    <div className="pb-6">
      <WorldHero
        view={view}
        data={data}
        firstName={firstName}
        kindFilter={view === "acheteurs" ? buyerKindFilter : view === "entreprises" && data.companies !== 0 ? firmKindFilter : undefined}
        originFilter={view === "entreprises" && data.companies !== 0 ? firmOriginFilter : undefined}
      />
      {(view === "accueil" || view === "sources") && <SourcesListPage hideTitle query={query} preloaded={data.sources} />}
      {view === "acheteurs" && (
        <BuyersListPage hideTitle query={query} preloaded={data.buyers} kind={buyerKind} onKindChange={setBuyerKind} hideKindButtons />
      )}
      {view === "entreprises" && data.companies === 0 && (
        <ComingSoon
          Icon={Store}
          title="Les pages des entreprises arrivent"
          text="Chaque entreprise pourra créer sa page sur AOMakity et se présenter aux émetteurs."
          points={["Activités, références et contacts publiés par l'entreprise elle-même", "Badge « vérifiée » après contrôle de l'immatriculation", "Les marchés remportés sur AOMakity affichés sur la page"]}
        />
      )}
      {view === "entreprises" && data.companies !== 0 && (
        <FirmsListPage
          hideTitle
          query={query}
          kind={firmKind}
          onKindChange={setFirmKind}
          hideKindButtons
          origin={firmOrigin}
          onOriginChange={setFirmOrigin}
          hideOriginButtons
          onResult={setFirmResult}
        />
      )}
    </div>
  );
}
