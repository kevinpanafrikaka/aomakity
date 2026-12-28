import { ArrowRight, CalendarClock, FilePenLine, Plus, ShieldCheck, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { deadlineMs, tenderState } from "../lib/issuer";
import { useIssuerSpace } from "./context";
import { BTN, CARD, Empty, TenderCards, formatDeadline, tenderHref } from "./ui";

interface Task {
  key: string;
  Icon: LucideIcon;
  title: string;
  subject: string;
  action: string;
  to: string;
}

const SOON_MS = 3 * 86_400_000;

// Accueil émetteur : ce qui demande une action d'abord, puis les derniers appels d'offres.
export default function HomePage() {
  const { tenders, verified } = useIssuerSpace();
  const tasks: Task[] = [];
  if (!verified) {
    tasks.push({ key: "verify", Icon: ShieldCheck, title: "Vérifier ton entreprise", subject: "Site web et adresse email du même domaine", action: "Vérifier", to: "/app/emetteur/organisation#verification" });
  }
  for (const tender of tenders) {
    if (tenderState(tender) === "En cours" && tender.deadlineAt && deadlineMs(tender.deadlineAt) - Date.now() < SOON_MS) {
      tasks.push({ key: tender.id, Icon: CalendarClock, title: `Clôture le ${formatDeadline(tender.deadlineAt)}`, subject: tender.title, action: "Voir", to: tenderHref(tender) });
    }
  }
  for (const tender of tenders.filter((t) => t.status === "draft").slice(0, 3)) {
    tasks.push({ key: tender.id, Icon: FilePenLine, title: "Brouillon à terminer", subject: tender.title, action: "Continuer", to: tenderHref(tender) });
  }

  return (
    <div className="space-y-9">
      {tasks.length > 0 && (
        <section>
          <h2 className="font-sans! text-lg font-bold text-ink">À faire</h2>
          <ul className={`${CARD} mt-3 divide-y divide-line`}>
            {tasks.map(({ key, Icon, title, subject, action, to }) => (
              <li key={key}>
                <Link to={to} className="flex min-h-16 items-center gap-3 px-4 py-3.5 hover:bg-surface sm:gap-4 sm:px-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface">
                    <Icon className="h-5 w-5 text-lime-deep" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold text-ink">{title}</span>
                    <span className="block truncate text-sm text-ink-soft">{subject}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-lime-deep">
                    <span className="hidden sm:inline">{action}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tenders.length === 0 ? (
        <Empty title="Prépare ton premier appel d'offres">
          <Link to="/app/emetteur/publier" className={BTN}>
            <Plus className="h-5 w-5" aria-hidden="true" /> Publier un AO
          </Link>
        </Empty>
      ) : (
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-sans! text-lg font-bold text-ink">Derniers appels d'offres</h2>
            <Link to="/app/emetteur/publier" className={`${BTN} w-full sm:w-auto`}>
              <Plus className="h-5 w-5" aria-hidden="true" /> Publier un AO
            </Link>
          </div>
          <TenderCards tenders={tenders.slice(0, 3)} />
          {tenders.length > 3 && (
            <Link to="/app/emetteur/publications" className="mt-5 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-lime-deep">
              Tout voir <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
