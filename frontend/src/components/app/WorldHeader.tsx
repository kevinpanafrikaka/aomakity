import { Building2, Globe, Rss, Store } from "lucide-react";

// En-tête d'AOMakity World (01/10/2026) : titre + onglets. « Mes sources » (le fil des sources suivies) y est rangé avec les annuaires.
// « Mes sources » est un état de l'accueil (pas une adresse) : son onglet est un bouton ; les trois autres sont des adresses /app/monde/...
export type WorldView = "mes-sources" | "sources" | "acheteurs" | "entreprises";

const LINK_VIEWS: Array<{ id: Exclude<WorldView, "mes-sources">; label: string; Icon: typeof Rss }> = [
  { id: "sources", label: "Sources", Icon: Rss },
  { id: "acheteurs", label: "Acheteurs", Icon: Building2 },
  { id: "entreprises", label: "Entreprises", Icon: Store },
];

const pill = (active: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-bold ${active ? "bg-ink text-white" : "bg-[#f0f3ee] text-ink-soft hover:text-ink"}`;

export default function WorldHeader({ active, onMySources, compact = false }: { active: WorldView; onMySources: () => void; compact?: boolean }) {
  return (
    <section className="mb-4 rounded-xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(22,33,26,0.04)] sm:p-5">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lime/15 text-[#4f7a22]">
          <Globe className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="font-head text-2xl font-bold leading-tight text-ink sm:text-3xl">AOMakity World</h1>
          {!compact && <p className="mt-0.5 text-[15px] text-ink-soft">L'annuaire du marché guinéen : sources, acheteurs et entreprises.</p>}
        </div>
      </div>
      <nav aria-label="AOMakity World" className="-mb-1 mt-4 flex gap-1 overflow-x-auto">
        <button type="button" onClick={onMySources} aria-current={active === "mes-sources" ? "page" : undefined} className={`cursor-pointer ${pill(active === "mes-sources")}`}>
          <Rss className="h-4 w-4" aria-hidden="true" />
          Mes sources
        </button>
        {LINK_VIEWS.map(({ id, label, Icon }) => (
          <a key={id} href={`/app/monde/${id}`} aria-current={active === id ? "page" : undefined} className={pill(active === id)}>
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
            {id === "entreprises" && <span className="rounded-full bg-lime/20 px-2 py-0.5 text-[11px] font-bold text-[#4f7a22]">bientôt</span>}
          </a>
        ))}
      </nav>
    </section>
  );
}
