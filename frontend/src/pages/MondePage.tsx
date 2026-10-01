import { Building2, Globe, Rss, Store } from "lucide-react";
import { useLocation } from "react-router-dom";
import { BuyersListPage } from "./AcheteursPage";
import { SourcesListPage } from "./SourcesPage";

// AOMakity World (01/10/2026, demande de Kevin) : l'annuaire du marché guinéen, au même endroit : les sources qui publient, les acheteurs qui lancent
// les appels d'offres et (bientôt) les entreprises qui les remportent. Première tranche : les pages Sources et Acheteurs existantes, réunies sous
// des onglets ; les fiches entreprise attendent la validation de la liste (docs/entreprises.md).
type View = "sources" | "acheteurs" | "entreprises";

const VIEWS: Array<{ id: View; label: string; Icon: typeof Rss }> = [
  { id: "sources", label: "Sources", Icon: Rss },
  { id: "acheteurs", label: "Acheteurs", Icon: Building2 },
  { id: "entreprises", label: "Entreprises", Icon: Store },
];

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

export function MondePage() {
  const last = useLocation().pathname.split("/").filter(Boolean)[2];
  const view: View = VIEWS.some((v) => v.id === last) ? (last as View) : "sources";

  return (
    <div className="pb-6">
      <section className="rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(22,33,26,0.04)] sm:p-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lime/15 text-[#4f7a22]">
            <Globe className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="font-head text-2xl font-bold leading-tight text-ink sm:text-3xl">AOMakity World</h1>
            <p className="mt-0.5 text-[15px] text-ink-soft">L'annuaire du marché guinéen : sources, acheteurs et entreprises.</p>
          </div>
        </div>
        <nav aria-label="AOMakity World" className="-mb-1 mt-4 flex gap-1 overflow-x-auto">
          {VIEWS.map(({ id, label, Icon }) => (
            <a
              key={id}
              href={`/app/monde/${id}`}
              aria-current={view === id ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-bold ${
                view === id ? "bg-ink text-white" : "bg-[#f0f3ee] text-ink-soft hover:text-ink"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
              {id === "entreprises" && <span className="rounded-full bg-lime/20 px-2 py-0.5 text-[11px] font-bold text-[#4f7a22]">bientôt</span>}
            </a>
          ))}
        </nav>
      </section>

      {view === "sources" && <SourcesListPage hideTitle />}
      {view === "acheteurs" && <BuyersListPage hideTitle />}
      {view === "entreprises" && <EntreprisesSoon />}
    </div>
  );
}
