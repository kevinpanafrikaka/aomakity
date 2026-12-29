import { ArrowRight, CalendarClock, FilePenLine, Plus, ShieldCheck, Tag, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { Coin } from "../components/aom/Aom";
import { PUBLISH_COST } from "../lib/aom";
import { deadlineMs, tenderState, type IssuerTender } from "../lib/issuer";
import { useIssuerSpace } from "./context";
import { TYPE_ICONS } from "./typeIcons";
import { BTN, CARD, Empty, TenderCards, formatDeadline, tenderHref } from "./ui";

interface Task {
  key: string;
  Icon?: LucideIcon; // absente : la pièce AOM
  title: string;
  subject: string;
  action: string;
  to: string;
}

const SOON_MS = 3 * 86_400_000;

// Accueil émetteur : ce qui demande une action d'abord, puis les derniers appels d'offres.
export default function HomePage() {
  const { me, lists, tenders, verified, balance } = useIssuerSpace();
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

  // Ordinateur seulement pour l'instant : le solde ne compte qu'une fois l'entreprise en règle pour publier 15 jours.
  const desktopTasks: Task[] =
    balance !== null && balance < PUBLISH_COST
      ? [...tasks.slice(0, verified ? 0 : 1), { key: "topup", title: "Recharger ton solde", subject: "25 AOM pour publier 15 jours", action: "Recharger", to: "/app/emetteur/solde#recharger" }, ...tasks.slice(verified ? 0 : 1)]
      : tasks;

  return (
    <>
      <DesktopHome name={me.companyName ?? me.firstName} types={lists.procurementTypes} tasks={desktopTasks} tenders={tenders} />
    <div className="space-y-9 lg:hidden">
      {tasks.length > 0 && (
        <section>
          <h2 className="font-sans! text-lg font-bold text-ink">À faire</h2>
          <ul className={`${CARD} mt-3 divide-y divide-line`}>
            {tasks.map(({ key, Icon, title, subject, action, to }) => (
              <li key={key}>
                <Link to={to} className="flex min-h-16 items-center gap-3 px-4 py-3.5 hover:bg-surface sm:gap-4 sm:px-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface">
                    {Icon && <Icon className="h-5 w-5 text-lime-deep" aria-hidden="true" />}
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
    </>
  );
}

// Accueil sur ordinateur (29/12/2026) : un seul geste au centre, choisir le type de marché, qui ouvre le formulaire
// « Publier un AO ». Pas de champ de saisie : il faisait penser à une discussion (retour de Kevin).
function DesktopHome({ name, types, tasks, tenders }: { name: string | null; types: string[]; tasks: Task[]; tenders: IssuerTender[] }) {
  const hour = new Date().getHours();

  return (
    <div className="mx-auto hidden max-w-[820px] pt-[8vh] lg:block">
      <h1 className="flex items-center justify-center gap-3 text-center font-head text-[38px] font-bold leading-tight text-ink">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#16211a]">
          <img src="/brand/globe-blanc.png" alt="" className="h-7 w-7 object-contain" />
        </span>
        <span className="line-clamp-2">
          {hour >= 5 && hour < 18 ? "Bonjour" : "Bonsoir"}
          {name && `, ${name}`}
        </span>
      </h1>

      <section className="mt-9">
        <h2 className="text-center font-sans! text-[17px] font-medium text-ink-soft">Quel type d'appel d'offres veux-tu publier ?</h2>
        <ul className="mt-5 grid grid-cols-4 gap-3">
          {types.map((type) => {
            const Icon = TYPE_ICONS[type] ?? Tag;
            return (
              <li key={type}>
                <Link to="/app/emetteur/publier" state={{ procurementType: type }} className={`${CARD} flex h-32 flex-col items-center justify-center gap-3 text-[15px] font-bold text-ink transition hover:border-lime hover:shadow-md`}>
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-lime/15">
                    <Icon className="h-6 w-6 text-lime-deep" aria-hidden="true" />
                  </span>
                  {type}
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {tasks.length > 0 && (
        <section className="mt-10">
          <h2 className="font-sans! text-[15px] font-semibold text-ink-soft">À faire</h2>
          <ul className="mt-3 grid grid-cols-2 gap-3">
            {tasks.slice(0, 4).map(({ key, Icon, title: label, subject, to }) => (
              <li key={key} className="min-w-0">
                <Link to={to} className={`${CARD} flex h-full items-center gap-3 px-4 py-3.5 transition hover:border-lime`}>
                  {Icon ? <Icon className="h-5 w-5 shrink-0 text-lime-deep" aria-hidden="true" /> : <Coin size={22} />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold text-ink">{label}</span>
                    <span className="block truncate text-sm text-ink-soft">{subject}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tenders.length > 0 && (
        <section className="mt-10">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-sans! text-[15px] font-semibold text-ink-soft">Appels d'offres récents</h2>
            <Link to="/app/emetteur/publications" className="text-[15px] font-semibold text-ink-soft hover:text-ink">
              Tout afficher
            </Link>
          </div>
          <TenderCards tenders={tenders.slice(0, 3)} />
        </section>
      )}
    </div>
  );
}
