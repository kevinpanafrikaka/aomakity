import type { ReactNode } from "react";
import { Check, Minus } from "lucide-react";

// Contenu des forfaits, par rubriques alignées (Lire, Être alerté, Répondre). Partagé par la page Tarifs et la page
// de choix du forfait (/abonnement) pour que les deux disent toujours la même chose.
// Seule différence entre Nakry et Nimba : la zone des alertes (Conakry / toute la Guinée), décision du 26/12/2026.

interface Row {
  text: ReactNode;
  off?: boolean; // ce que le forfait n'a pas (en gris, avec un tiret)
  strong?: boolean; // la ligne qui fait la différence
}

interface PlanContent {
  read: Row[];
  alerts: Row[];
  apply: Row[];
}

const PAID_READ: Row[] = [{ text: "Tous les appels d'offres" }, { text: "Résumés IA et recherche" }, { text: "Fichier Excel" }];
const PAID_APPLY: Row[] = [{ text: "Postuler en ligne aux AO d'AOMakity", strong: true }];

const CONTENT: Record<"free" | "pro" | "entreprise", PlanContent> = {
  free: {
    read: [{ text: "Tous les appels d'offres" }, { text: "Résumés IA et recherche" }, { text: "Pas d'export", off: true }],
    alerts: [{ text: "Aucune alerte", off: true }, { text: "Ni rapport ni rappel", off: true }],
    apply: [{ text: "Pas de candidature en ligne", off: true }],
  },
  pro: {
    read: PAID_READ,
    alerts: [{ text: <>AO de <b>Conakry</b>, tous secteurs</>, strong: true }, { text: "Alertes instantanées + rapport quotidien" }],
    apply: PAID_APPLY,
  },
  entreprise: {
    read: PAID_READ,
    alerts: [{ text: <>AO de <b>toute la Guinée</b></>, strong: true }, { text: "Alertes instantanées + rapport quotidien" }],
    apply: PAID_APPLY,
  },
};

function Group({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-ink-soft/80">{title}</p>
      <ul className="mt-2 space-y-2 text-[15px]">
        {rows.map((row, i) => (
          <li key={i} className={`flex items-start gap-2.5 ${row.off ? "text-ink-soft/70" : "text-ink"} ${row.strong ? "font-bold" : ""}`}>
            {row.off ? (
              <Minus className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft/50" aria-hidden="true" />
            ) : (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime" strokeWidth={3} aria-hidden="true" />
            )}
            <span>
              {row.off && <span className="sr-only">Non inclus : </span>}
              {row.text}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PlanRows({ plan }: { plan: "free" | "pro" | "entreprise" }) {
  const content = CONTENT[plan];
  return (
    <>
      <Group title="Lire" rows={content.read} />
      <Group title="Être alerté" rows={content.alerts} />
      <Group title="Répondre" rows={content.apply} />
    </>
  );
}
