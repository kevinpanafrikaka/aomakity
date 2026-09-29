import { useEffect, useState } from "react";
import { CalendarClock, Flame } from "lucide-react";
import { SourceAvatar } from "../SourceBadge";
import { MIN_COUNT_DISPLAY, fetchTenders, toggleFollow, type MyProfile, type SourceProfile, type TenderCard } from "../../lib/api";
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

// Colonne de droite (grand écran) : échéances, populaires, sources à suivre. Les cartes vides ne s'affichent pas.
export default function RightRail({ me, sources, onFollowed }: { me: MyProfile; sources: SourceProfile[]; onFollowed: (slug: string) => void }) {
  const [soon, setSoon] = useState<TenderCard[]>([]);
  const [popular, setPopular] = useState<TenderCard[]>([]);
  const profile = { sectors: me.sectors, regions: me.regions, marketTypes: me.marketTypes };

  useEffect(() => {
    fetchTenders(1, 4, profile, undefined, { sort: "deadline", deadlineWithin: 14 }).then((r) => setSoon(r.tenders)).catch(() => undefined);
    fetchTenders(1, 6, undefined, undefined, { sort: "popular" })
      .then((r) => setPopular(r.tenders.filter((t) => t.stats.views >= MIN_COUNT_DISPLAY).slice(0, 4)))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const suggestions = sources.filter((s) => !s.following).slice(0, 3);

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
      {suggestions.length > 0 && (
        <Card title="Sources à suivre">
          <ul className="space-y-3">
            {suggestions.map((s) => (
              <li key={s.slug} className="flex items-center gap-3">
                <SourceAvatar source={s} size={36} />
                <a href={`/sources/${s.slug}`} className="min-w-0 flex-1 truncate text-sm font-semibold text-ink hover:text-lime">{s.name}</a>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if ((await toggleFollow(s.slug)) === true) onFollowed(s.slug);
                    } catch {
                      // échec réseau : rien ne change
                    }
                  }}
                  className="min-h-9 shrink-0 cursor-pointer rounded-full bg-lime px-3 text-sm font-semibold text-ink hover:bg-[#9ccc65]"
                >
                  Suivre
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {me.plan === "free" && (
        <section className="overflow-hidden rounded-xl bg-darker p-4 text-white">
          <h2 className="font-head text-base font-bold">Alertes désactivées</h2>
          <p className="mt-1 text-sm text-white/75">Passe en Pro pour être prévenu chaque jour des appels d'offres qui te correspondent.</p>
          <a href="/abonnement?plan=pro" className="mt-3 inline-flex min-h-10 items-center rounded bg-lime px-4 text-sm font-semibold text-ink hover:bg-[#9ccc65]">
            Voir Pro
          </a>
        </section>
      )}
    </>
  );
}
