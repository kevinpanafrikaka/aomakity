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

// Colonne de droite (grand écran) : échéances et populaires seulement (05/10/2026, demande de Kevin : retrait
// de « Sources à suivre » et du bandeau Pro). Les cartes vides ne s'affichent pas ; 6 AO par carte plutôt que 4,
// la place laissée libre par les deux blocs retirés.
export default function RightRail({ me }: { me: MyProfile }) {
  const [soon, setSoon] = useState<TenderCard[]>([]);
  const [popular, setPopular] = useState<TenderCard[]>([]);
  const profile = { sectors: me.sectors, regions: me.regions, marketTypes: me.marketTypes };

  useEffect(() => {
    fetchTenders(1, 6, profile, undefined, { sort: "deadline", deadlineWithin: 14 }).then((r) => setSoon(r.tenders)).catch(() => undefined);
    fetchTenders(1, 8, undefined, undefined, { sort: "popular" })
      .then((r) => setPopular(r.tenders.filter((t) => t.stats.views >= MIN_COUNT_DISPLAY).slice(0, 6)))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {soon.length > 0 && (
        <Card title="Se terminent bientôt" icon={CalendarClock}>
          <ul className="divide-y divide-line">
            {soon.map((t) => {
              const left = daysUntil(t.deadline_at);
              return <MiniTender key={t.id} tender={t} hint={left === null ? "" : deadlineLabel(left)} />;
            })}
          </ul>
        </Card>
      )}
      {popular.length > 0 && (
        <Card title="Populaires" icon={Flame}>
          <ul className="divide-y divide-line">
            {popular.map((t) => <MiniTender key={t.id} tender={t} hint={`${t.stats.views} vues`} />)}
          </ul>
        </Card>
      )}
    </>
  );
}
