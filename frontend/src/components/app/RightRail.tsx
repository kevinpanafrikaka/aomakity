import { useEffect, useState } from "react";
import { CalendarClock, Flame } from "lucide-react";
import { MIN_COUNT_DISPLAY, fetchTenders, type MyProfile, type TenderCard } from "../../lib/api";
import { daysUntil, deadlineLabel } from "../../lib/dates";

function Card({ title, icon: Icon, children }: { title: string; icon?: typeof Flame; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-white p-4">
      <h2 className="flex items-center gap-2 font-head text-base font-bold text-ink">
        {Icon && <Icon className="h-4 w-4 text-lime" aria-hidden="true" />}
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function MiniTender({ tender, hint }: { tender: TenderCard; hint: string }) {
  return (
    <li>
      <a href={`/ao/${encodeURIComponent(tender.id)}`} className="block rounded-md py-1.5 hover:text-lime">
        <span className="line-clamp-2 text-sm font-semibold text-ink">{tender.title}</span>
        <span className="text-xs text-ink-soft">{hint}</span>
      </a>
    </li>
  );
}

const VIEWS = [
  { value: "deadline", label: "Se terminent bientôt" },
  { value: "popular", label: "Populaires" },
] as const;
type View = (typeof VIEWS)[number]["value"];

// Colonne de droite (grand écran) : échéances et populaires (05/10/2026, demande de Kevin : retrait de « Sources
// à suivre » et du bandeau Pro, puis ajout d'un sélecteur pour choisir laquelle des deux catégories afficher —
// « Se terminent bientôt » par défaut). Une seule carte à la fois, 8 AO plutôt que 6 vu la place disponible.
export default function RightRail({ me }: { me: MyProfile }) {
  const [view, setView] = useState<View>("deadline");
  const [soon, setSoon] = useState<TenderCard[]>([]);
  const [popular, setPopular] = useState<TenderCard[]>([]);
  const profile = { sectors: me.sectors, regions: me.regions, marketTypes: me.marketTypes };

  useEffect(() => {
    fetchTenders(1, 8, profile, undefined, { sort: "deadline", deadlineWithin: 14 }).then((r) => setSoon(r.tenders)).catch(() => undefined);
    fetchTenders(1, 10, undefined, undefined, { sort: "popular" })
      .then((r) => setPopular(r.tenders.filter((t) => t.stats.views >= MIN_COUNT_DISPLAY).slice(0, 8)))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (soon.length === 0 && popular.length === 0) return null;

  return (
    <>
      <div className="flex gap-1 rounded-xl border border-line bg-white p-1" role="group" aria-label="Colonne de droite">
        {VIEWS.map(({ value, label }) => {
          const active = view === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => setView(value)}
              aria-pressed={active}
              className={`flex-1 cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                active ? "bg-lime/15 text-lime-deep" : "text-ink-soft hover:text-ink"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      {view === "deadline" && soon.length > 0 && (
        <Card title="Se terminent bientôt" icon={CalendarClock}>
          <ul className="divide-y divide-line">
            {soon.map((t) => {
              const left = daysUntil(t.deadline_at);
              return <MiniTender key={t.id} tender={t} hint={left === null ? "" : deadlineLabel(left)} />;
            })}
          </ul>
        </Card>
      )}
      {view === "popular" && popular.length > 0 && (
        <Card title="Populaires" icon={Flame}>
          <ul className="divide-y divide-line">
            {popular.map((t) => <MiniTender key={t.id} tender={t} hint={`${t.stats.views} vues`} />)}
          </ul>
        </Card>
      )}
    </>
  );
}
