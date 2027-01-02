import { useEffect, useState, type ReactNode } from "react";
import { NoticeIcon, type NoticeIconName } from "../icons/MenuImages";
import { CardIcon } from "../icons/CardIcon";
import { MIN_COUNT_DISPLAY, fetchFavorites, fetchTenders, parseIssuerCard, type Plan, type TenderCard } from "../../lib/api";
import { adOfTheDay } from "../../lib/ads";
import { fetchMyApplications, type MyApplicationSummary } from "../../lib/candidature";
import { daysUntil, deadlineLabel } from "../../lib/dates";
import { isClosed } from "../../lib/favorites";

// Panneau de droite de l'espace soumissionnaire (02/01/2027, demande de Kevin). Forfait payant : « À faire » puis les AO
// les plus consultés. Compte gratuit : les plus consultés puis un emplacement publicitaire.
const SOON = 7; // jours : un favori qui se termine d'ici là devient une tâche

interface Task {
  key: string;
  icon: NoticeIconName;
  title: string;
  subject: string;
  hint: string;
  href: string;
  progress?: number; // 0 à 1
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-sans! text-[17px] font-bold text-ink">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

const ending = (deadline: string | null) => {
  const left = daysUntil(deadline);
  return left === null ? "" : deadlineLabel(left);
};
const tenderHref = (id: string) => `/app?ao=${encodeURIComponent(id)}`;

function buildTasks(applications: MyApplicationSummary[], favorites: TenderCard[]): Task[] {
  const drafts = applications
    .filter((a) => a.status === "draft")
    .map((a) => ({
      key: `c-${a.tenderId}`,
      icon: "evaluer" as const,
      title: a.provided >= a.required ? "Dépose ta candidature" : `${a.provided} pièce${a.provided > 1 ? "s" : ""} sur ${a.required}`,
      subject: a.title,
      hint: ending(a.deadlineAt),
      href: `/app/candidature/${encodeURIComponent(a.tenderId)}`,
      progress: a.required ? a.provided / a.required : 1,
      left: daysUntil(a.deadlineAt) ?? 99,
    }));
  const known = new Set(applications.map((a) => a.tenderId)); // déjà commencé ou déposé : pas deux fois la même tâche
  const soon = favorites
    .filter((t) => !known.has(t.id) && !isClosed(t))
    .map((t) => ({ t, left: daysUntil(t.deadline_at) }))
    .filter((x): x is { t: TenderCard; left: number } => x.left !== null && x.left <= SOON)
    .map(({ t, left }) => ({ key: `f-${t.id}`, icon: "rappel" as const, title: "Favori à traiter", subject: t.title, hint: deadlineLabel(left), href: tenderHref(t.id), left }));
  return [...drafts, ...soon].sort((a, b) => a.left - b.left).slice(0, 5);
}

function Tasks({ refreshKey }: { refreshKey: string }) {
  const [data, setData] = useState<{ tasks: Task[]; submitted: MyApplicationSummary[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Une des deux listes indisponible : on montre l'autre.
    Promise.all([fetchMyApplications().catch(() => []), fetchFavorites().catch(() => null)]).then(([applications, favorites]) => {
      if (!cancelled) setData({ tasks: buildTasks(applications, favorites ?? []), submitted: applications.filter((a) => a.status === "submitted" && a.state !== "opened" && a.state !== "cancelled") });
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (!data) return null;
  return (
    <>
      <Block title="À faire">
        {data.tasks.length === 0 ? (
          <p className="rounded-xl border border-line bg-white p-4 text-sm leading-relaxed text-ink-soft">Rien d'urgent. Tes candidatures à terminer et tes favoris bientôt clos s'afficheront ici.</p>
        ) : (
          <ul className="space-y-2">
            {data.tasks.map((task) => (
              <li key={task.key}>
                <a href={task.href} className="flex gap-3 rounded-xl border border-line bg-white p-3.5 transition hover:border-lime">
                  <NoticeIcon name={task.icon} className="h-9 w-9" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold text-ink">{task.title}</span>
                    <span className="line-clamp-2 text-sm leading-snug text-ink-soft">{task.subject}</span>
                    {task.progress !== undefined && (
                      <span className="mt-2 block h-1.5 rounded-full bg-line" aria-hidden="true">
                        <span className="block h-full rounded-full bg-lime" style={{ width: `${Math.round(task.progress * 100)}%` }} />
                      </span>
                    )}
                    <span className="mt-1.5 block text-xs font-semibold text-ink">{task.hint}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </Block>
      {data.submitted.length > 0 && (
        <Block title="Candidatures déposées">
          <ul className="divide-y divide-line rounded-xl border border-line bg-white px-3.5">
            {data.submitted.map((a) => (
              <li key={a.tenderId}>
                <a href={`/app/candidature/${encodeURIComponent(a.tenderId)}`} className="flex gap-3 py-3">
                  <CardIcon name="candidature" className="h-8 w-8" />
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm font-semibold text-ink hover:text-lime-deep">{a.title}</span>
                    <span className="text-xs text-ink-soft">{ending(a.deadlineAt)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </>
  );
}

function Popular() {
  const [tenders, setTenders] = useState<TenderCard[]>([]);
  const [open, setOpen] = useState(false); // « Voir plus » : le classement des 10 premiers, sur place

  useEffect(() => {
    fetchTenders(1, 10, undefined, undefined, { sort: "popular" })
      // Le serveur choisit d'après les vues des 7 derniers jours ; on range les 10 retenus par le nombre affiché (total des
      // vues), sinon « 7, 6, 7 vues » se lit comme un classement faux.
      .then((r) => setTenders(r.tenders.filter((t) => t.stats.views >= MIN_COUNT_DISPLAY).sort((a, b) => b.stats.views - a.stats.views)))
      .catch(() => undefined);
  }, []);

  if (tenders.length === 0) return null;
  return (
    <Block title="Les plus consultés">
      <ol className="divide-y divide-line rounded-xl border border-line bg-white px-3.5">
        {(open ? tenders : tenders.slice(0, 3)).map((t, index) => (
          <li key={t.id}>
            <a href={tenderHref(t.id)} title={t.title} className="group flex items-center gap-3 py-2.5">
              <span className="w-5 shrink-0 text-center font-head text-xl font-bold leading-tight text-lime-deep">{index + 1}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold leading-snug text-ink group-hover:text-lime-deep">{t.title}</span>
                <span className="text-xs text-ink-soft">
                  {t.stats.views} vues{parseIssuerCard(t.issuer_card)?.demo ? " · Démonstration" : t.deadline_at && ` · ${ending(t.deadline_at)}`}
                </span>
              </span>
            </a>
          </li>
        ))}
        {tenders.length > 3 && (
          <li>
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="min-h-11 w-full cursor-pointer text-left text-sm font-bold text-lime-deep hover:underline">
              {open ? "Voir moins" : "Voir plus"}
            </button>
          </li>
        )}
      </ol>
    </Block>
  );
}

function AdSlot() {
  const ad = adOfTheDay();
  if (ad) {
    return (
      <section aria-label="Publicité">
        <p className="text-xs font-semibold text-ink-soft">Publicité</p>
        <a href={ad.url} target="_blank" rel="sponsored noopener noreferrer" className="mt-2 block overflow-hidden rounded-xl border border-line bg-white">
          <img src={ad.image} alt="" className="aspect-video w-full object-cover" />
          <span className="block p-3.5">
            <span className="block text-[15px] font-bold text-ink">{ad.title}</span>
            <span className="text-sm text-ink-soft">{ad.advertiser}</span>
          </span>
        </a>
      </section>
    );
  }
  return (
    <section className="rounded-xl border border-line bg-white p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-lime/20">
          <CardIcon name="nimba" className="h-10 w-10" />
        </span>
        <h2 className="font-head text-lg font-bold leading-tight text-ink">Ne rate plus un appel d'offres</h2>
      </div>
      <p className="mt-2.5 text-sm leading-snug text-ink-soft">Sois prévenu dès qu'un marché te correspond, et postule en ligne.</p>
      <a href="/abonnement?plan=entreprise" className="mt-3 flex min-h-11 items-center justify-center rounded-lg bg-lime px-4 text-sm font-bold text-[#16211a] hover:opacity-90">
        Voir les forfaits
      </a>
    </section>
  );
}

export default function BidderPanel({ plan, refreshKey, hideTasks = false }: { plan: Plan; refreshKey: string; hideTasks?: boolean }) {
  if (plan === "free") {
    return (
      <>
        <Popular />
        <AdSlot />
      </>
    );
  }
  return (
    <>
      {/* « AO suivis » montre déjà les candidatures et les favoris : pas deux fois. */}
      {!hideTasks && <Tasks refreshKey={refreshKey} />}
      <Popular />
    </>
  );
}
