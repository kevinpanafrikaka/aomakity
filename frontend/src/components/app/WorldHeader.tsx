import type { ComponentType } from "react";
import { Store } from "lucide-react";
import { BuildingIcon, GlobeIcon, RssIcon } from "../icons/NavIcons";

// En-tête d'AOMakity World (01/10/2026) : titre + onglets. Trois boutons : Sources, Émetteurs, Entreprises. « Mes sources » (le fil des sources suivies) est un interrupteur dans Sources.
// « Mes sources » est un état de l'accueil (pas une adresse) : son onglet est un bouton ; les trois autres sont des adresses /app/monde/...
export type WorldView = "accueil" | "mes-sources" | "sources" | "acheteurs" | "entreprises";

const LINK_VIEWS: Array<{ id: Exclude<WorldView, "accueil" | "mes-sources">; label: string; Icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }> }> = [
  { id: "sources", label: "Sources", Icon: RssIcon },
  { id: "acheteurs", label: "Émetteurs", Icon: BuildingIcon },
  { id: "entreprises", label: "Entreprises", Icon: Store },
];

const pill = (active: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-bold ${active ? "bg-ink text-white" : "bg-surface text-ink-soft hover:text-ink"}`;

export function WorldNav({ active }: { active: WorldView }) {
  return (
    <nav aria-label="AOMakity World" className="-mb-1 mt-4 flex gap-1 overflow-x-auto">
      {LINK_VIEWS.map(({ id, label, Icon }) => {
        const on = active === id || (id === "sources" && active === "mes-sources");
        return (
          <a key={id} href={`/app/monde/${id}`} aria-current={on ? "page" : undefined} className={pill(on)}>
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </a>
        );
      })}
    </nav>
  );
}

export default function WorldHeader({ active, compact = false, children }: { active: WorldView; onMySources?: () => void; compact?: boolean; children?: React.ReactNode }) {
  return (
    <section className={`mb-4 rounded-xl border border-line p-4 shadow-[0_1px_2px_rgba(22,33,26,0.04)] sm:p-5 ${active === "accueil" ? "bg-gradient-to-b from-[#eef6e0] via-white via-60% to-white dark:from-[#1b2a1a] dark:via-darker dark:to-darker" : "bg-white"}`}>
      <div className="flex items-center gap-3">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lime/15 text-lime-deep">
          <GlobeIcon className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="font-head text-2xl font-bold leading-tight text-ink sm:text-3xl"><a href="/app/monde">AOMakity World</a></h1>
          {!compact && <p className="mt-0.5 text-[15px] text-ink-soft">Sources, émetteurs et entreprises.</p>}
        </div>
      </div>
      <WorldNav active={active} />
      {children}
    </section>
  );
}
