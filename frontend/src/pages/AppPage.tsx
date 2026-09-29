import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LoaderCircle, Sparkles, X } from "lucide-react";
import AppLayout, { type Tab } from "../components/app/AppLayout";
import FilterBar, { NO_FILTERS, type FeedFilters } from "../components/app/FilterBar";
import ActivityChart from "../components/app/ActivityChart";
import RightRail from "../components/app/RightRail";
import TenderItem from "../components/TenderItem";
import { Bell, CalendarClock, ChevronRight, Moon, Sparkles as Spark, Sun, Sunset, Target } from "lucide-react";
import { buildGreeting, partOfDay } from "../lib/greeting";
import { daysUntil } from "../lib/dates";
import {
  fetchActivity,
  fetchFavorites,
  fetchFollowedSlugs,
  fetchMyProfile,
  fetchSources,
  fetchTenders,
  logoutUser,
  markSourceSeen,
  type ActivityDay,
  type MyProfile,
  type SourceProfile,
  type TenderCard,
} from "../lib/api";

// Accueil connecté, inspiré de Facebook (docs/accueil-facebook.md) : rangée de sources, onglets, filtres, fil en
// défilement continu. « Pour toi » = filtres du profil ; une recherche ou un filtre manuel prend le dessus.

const PAGE_SIZE = 10;

const TABS: Array<[Tab, string]> = [
  ["pour-toi", "Pour toi"],
  ["tous", "Tous"],
  ["mes-sources", "Mes sources"],
  ["enregistres", "Enregistrés"],
];

function DayIcon({ hour }: { hour: number }) {
  const part = partOfDay(hour);
  const Icon = part === "matin" ? Sun : part === "apres-midi" ? Sunset : Moon;
  return <Icon className="h-4 w-4 text-lime" aria-hidden="true" />;
}

export default function AppPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [tab, setTab] = useState<Tab>("pour-toi");
  const [tenders, setTenders] = useState<TenderCard[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerOpen, setBannerOpen] = useState(true);
  const [sources, setSources] = useState<SourceProfile[]>([]);
  const [sourceFilter, setSourceFilter] = useState<string | null>(null);
  const [filters, setFilters] = useState<FeedFilters>(NO_FILTERS);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState(""); // recherche « posée » (après une courte pause de frappe)
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [counts, setCounts] = useState<{ forYou: number; soon: number; today: number; nearestDays: number | null; nearest: { id: string; title: string } | null } | null>(null);
  const [activity, setActivity] = useState<ActivityDay[] | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    fetchSources().then(setSources).catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchMyProfile()
      .then((profile) => {
        if (cancelled) return;
        if (!profile) navigate("/inscription", { replace: true });
        else if (!profile.profileCompleted) navigate("/profil", { replace: true });
        else setMe(profile);
      })
      .catch(() => {
        if (!cancelled) setError("Impossible de charger ton espace. Vérifie ta connexion et réessaie.");
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  // Chiffres de la carte du haut : AO du profil, dont ceux qui se terminent dans la semaine et ceux publiés aujourd'hui.
  useEffect(() => {
    if (!me) return;
    const profile = { sectors: me.sectors, regions: me.regions, marketTypes: me.marketTypes };
    Promise.all([
      fetchTenders(1, 1, profile),
      fetchTenders(1, 1, profile, undefined, { deadlineWithin: 7 }),
      fetchTenders(1, 1, profile, undefined, { publishedWithin: 0 }),
      fetchTenders(1, 1, profile, undefined, { sort: "deadline", deadlineWithin: 30 }),
    ])
      .then(([forYou, soon, today, nearest]) =>
        setCounts({
          forYou: forYou.total,
          soon: soon.total,
          today: today.total,
          nearestDays: daysUntil(nearest.tenders[0]?.deadline_at ?? null),
          nearest: nearest.tenders[0] ? { id: nearest.tenders[0].id, title: nearest.tenders[0].title } : null,
        })
      )
      .catch(() => undefined);
    fetchActivity(profile).then(setActivity).catch(() => undefined);
  }, [me]);

  const load = useCallback(
    async (nextPage: number, replace: boolean) => {
      if (!me) return;
      setLoading(true);
      setError(null);
      try {
        if (tab === "enregistres") {
          const saved = (await fetchFavorites()) ?? [];
          setTenders(saved);
          setTotal(saved.length);
          setPage(1);
          return;
        }

        // Profil seulement dans « Pour toi » et hors recherche ; un filtre manuel remplace la dimension du profil.
        const fromProfile = tab === "pour-toi" && !query;
        const criteria = {
          sectors: filters.sector ? [filters.sector] : fromProfile ? me.sectors : [],
          regions: filters.region ? [filters.region] : fromProfile ? me.regions : [],
          marketTypes: filters.type ? [filters.type] : fromProfile ? me.marketTypes : [],
        };
        const extra = {
          q: query || undefined,
          // Recommandés : classement par pertinence dans « Pour toi » (hors recherche), récents ailleurs.
          sort: filters.sort === "auto" ? (fromProfile ? ("relevance" as const) : ("recent" as const)) : filters.sort,
          deadlineWithin: filters.deadline ? Number(filters.deadline) : undefined,
          publishedWithin: filters.published === "today" ? 0 : undefined,
        };

        let slugs: string[] | undefined = sourceFilter ? [sourceFilter] : undefined;
        if (tab === "mes-sources") {
          const followed = await fetchFollowedSlugs();
          if (followed.length === 0) {
            setTenders([]);
            setTotal(0);
            setPage(1);
            return;
          }
          slugs = sourceFilter ? [sourceFilter] : followed;
        }

        const result = await fetchTenders(nextPage, PAGE_SIZE, criteria, slugs, extra);
        setTenders((current) => (replace ? result.tenders : [...current, ...result.tenders]));
        setTotal(result.total);
        setPage(nextPage);
      } catch {
        setError("Impossible de charger les appels d'offres. Réessaie dans un instant.");
      } finally {
        setLoading(false);
      }
    },
    [me, tab, query, filters, sourceFilter]
  );

  useEffect(() => {
    void load(1, true);
  }, [load]);

  // Défilement continu : quand la fin du fil approche, on charge la page suivante.
  const hasMore = tab !== "enregistres" && tenders.length < total;
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading || error) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void load(page + 1, false);
      },
      { rootMargin: "500px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, error, load, page]);

  // Ouvrir « Mes sources » = avoir vu les nouveautés : la pastille de la cloche repart à zéro.
  useEffect(() => {
    if (tab !== "mes-sources") return;
    const fresh = sources.filter((source) => source.following && (source.new_count ?? 0) > 0);
    if (fresh.length === 0) return;
    fresh.forEach((source) => markSourceSeen(source.slug));
    setSources((all) => all.map((source) => (source.following ? { ...source, new_count: 0 } : source)));
  }, [tab, sources]);

  async function handleLogout() {
    await logoutUser().catch(() => undefined);
    navigate("/", { replace: true });
  }

  const greeting = buildGreeting({
    firstName: me?.firstName ?? null,
    hour: new Date().getHours(),
    forYou: counts?.forYou ?? 0,
    soon: counts?.soon ?? 0,
    today: counts?.today ?? 0,
    nearestDays: counts?.nearestDays ?? null,
  });

  const sourceById = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);

  if (!me) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        {error ? (
          <p role="alert" className="px-6 text-center text-ink-soft">{error}</p>
        ) : (
          <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
        )}
      </div>
    );
  }

  const heading = query
    ? `Résultats pour « ${query} »`
    : tab === "pour-toi"
      ? me.firstName ? `Bonjour ${me.firstName}` : "Bonjour"
      : TABS.find(([value]) => value === tab)?.[1];
  const subtitle = query
    ? "Recherche dans tous les appels d'offres actifs."
    : tab === "pour-toi"
      ? "Les appels d'offres actifs qui correspondent à ton profil."
      : tab === "tous"
        ? "Tous les appels d'offres actifs collectés par AOMakity."
        : tab === "mes-sources"
          ? "Les appels d'offres des sources que tu suis."
          : "Les appels d'offres que tu as enregistrés.";

  return (
    <AppLayout
      me={me}
      tab={tab}
      onTab={(value) => {
        setTab(value);
        setSourceFilter(null);
      }}
      search={search}
      onSearch={setSearch}
      onLogout={handleLogout}
      alertBadge={sources.reduce((sum, source) => sum + (source.new_count ?? 0), 0)}
      right={
        <RightRail
          me={me}
          sources={sources}
          onFollowed={(slug) => setSources((all) => all.map((s) => (s.slug === slug ? { ...s, following: true } : s)))}
        />
      }
    >
      {me.plan === "free" && bannerOpen && (
        <div className="relative mb-4 overflow-hidden rounded-xl bg-darker p-4 pr-12 text-white xl:hidden">
          <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-lime/20 blur-2xl" aria-hidden="true" />
          <p className="relative flex items-center gap-2 font-head text-base font-bold">
            <Sparkles className="h-5 w-5 text-lime" aria-hidden="true" />
            Tes alertes sont désactivées
          </p>
          <p className="relative mt-1 text-sm text-white/75">Passe en Pro pour être prévenu chaque jour des appels d'offres qui te correspondent.</p>
          <a href="/abonnement?plan=pro" className="relative mt-3 inline-flex min-h-10 items-center rounded bg-lime px-4 text-sm font-semibold text-ink hover:bg-[#9ccc65]">
            Voir Pro
          </a>
          <button
            type="button"
            onClick={() => setBannerOpen(false)}
            aria-label="Fermer"
            className="absolute right-1 top-1 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div role="tablist" aria-label="Affichage" className="mt-4 flex overflow-x-auto rounded-lg bg-line p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden">
        {TABS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => {
              setTab(value);
              setSourceFilter(null);
            }}
            className={`min-h-10 shrink-0 cursor-pointer rounded-md px-4 text-sm font-semibold transition-colors ${
              tab === value ? "bg-white text-ink shadow-sm" : "text-ink-soft hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab !== "enregistres" && !(tab === "pour-toi" && !query) && (
        <div className="mt-3">
          <FilterBar filters={filters} onChange={setFilters} />
        </div>
      )}

      {tab === "pour-toi" && !query ? (
        <section className="mt-4 overflow-hidden rounded-xl border border-line bg-white">
          <div className="bg-gradient-to-br from-[#eef6e0] via-[#f6faef] to-white px-4 pb-4 pt-4 sm:px-5">
            <div className="flex items-start justify-between gap-3">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft first-letter:uppercase">
                <DayIcon hour={new Date().getHours()} />
                <span className="first-letter:uppercase">
                  {new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}
                </span>
              </p>
              <a
                href={me.plan === "free" ? "/abonnement?plan=pro" : "/alertes"}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-ink-soft hover:bg-white hover:text-ink"
              >
                <Bell className="h-4 w-4 text-lime" aria-hidden="true" />
                {me.plan === "free" ? "Activer les alertes" : "Mes alertes"}
              </a>
            </div>
            <div className="mt-1 grid gap-4 md:grid-cols-[minmax(0,1fr)_230px] md:items-end">
              <div>
                <h1 className="font-head text-[28px] font-bold leading-tight text-ink">{greeting.title}</h1>
                <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">
                  {counts ? greeting.sentence : "Chargement de ton résumé…"}
                </p>
              </div>
              {activity && <ActivityChart days={activity} />}
            </div>
          </div>

          <div className="px-4 pb-4 sm:px-5">
            {counts?.nearest && counts.nearestDays !== null && counts.nearestDays <= 7 && (
              <a
                href={`/ao/${encodeURIComponent(counts.nearest.id)}`}
                className="mb-3 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 hover:border-red-300"
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-red-600">
                  <CalendarClock className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold uppercase tracking-wide text-red-700">
                    Prochaine échéance · {counts.nearestDays <= 0 ? "aujourd'hui" : counts.nearestDays === 1 ? "demain" : `dans ${counts.nearestDays} jours`}
                  </span>
                  <span className="block truncate text-sm font-semibold text-ink">{counts.nearest.title}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
              </a>
            )}

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {(
                [
                  { key: "you", icon: Target, value: counts?.forYou, label: "pour toi", active: JSON.stringify(filters) === JSON.stringify(NO_FILTERS), apply: NO_FILTERS, urgent: false },
                  {
                    key: "soon",
                    icon: CalendarClock,
                    value: counts?.soon,
                    label: "se terminent cette semaine",
                    active: filters.deadline === "7" && filters.sort === "deadline",
                    apply: { ...NO_FILTERS, deadline: "7", sort: "deadline" } as FeedFilters,
                    urgent: !!counts && counts.soon > 0 && counts.nearestDays !== null && counts.nearestDays <= 3,
                  },
                  {
                    key: "today",
                    icon: Spark,
                    value: counts?.today,
                    label: "nouveaux aujourd'hui",
                    active: filters.published === "today",
                    apply: { ...NO_FILTERS, published: "today" } as FeedFilters,
                    urgent: false,
                  },
                ] as const
              ).map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={() => setFilters(tile.apply)}
                    aria-pressed={tile.active}
                    className={`cursor-pointer rounded-xl border bg-white p-3 text-left shadow-[0_1px_2px_rgba(22,33,26,0.05)] transition hover:-translate-y-px hover:shadow-md ${
                      tile.active ? "border-lime ring-2 ring-lime/30" : tile.urgent ? "border-red-200" : "border-line"
                    }`}
                  >
                    <span className="flex items-center justify-between">
                      <span className={`font-head text-2xl font-bold leading-none sm:text-3xl ${tile.urgent ? "text-red-700" : "text-ink"}`}>{tile.value ?? "–"}</span>
                      <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full ${tile.urgent ? "bg-red-50 text-red-600" : "bg-lime/15 text-[#4f7a22]"}`}>
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </span>
                    <span className="mt-2 block text-xs font-semibold leading-tight text-ink-soft sm:text-[13px]">{tile.label}</span>
                  </button>
                );
              })}
            </div>

            {me.sectors.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink-soft">Tes secteurs</span>
                {me.sectors.slice(0, 6).map((sector) => {
                  const active = filters.sector === sector;
                  return (
                    <button
                      key={sector}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilters({ ...filters, sector: active ? "" : sector })}
                      className={`min-h-9 cursor-pointer rounded-full border px-3 text-sm font-semibold transition-colors ${
                        active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-lime"
                      }`}
                    >
                      {sector}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-3 border-t border-line pt-3">
              <FilterBar filters={filters} onChange={setFilters} />
            </div>
            {JSON.stringify(filters) !== JSON.stringify(NO_FILTERS) && (
              <p className="mt-3 text-sm font-semibold text-ink-soft" aria-live="polite">
                {loading && tenders.length === 0 ? "Chargement…" : `${total} ${total > 1 ? "appels d'offres affichés" : "appel d'offres affiché"}`}
              </p>
            )}
          </div>
        </section>
      ) : (
        <div className="mt-4">
          <h1 className="font-head text-2xl font-bold text-ink">{heading}</h1>
          <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>
          <p className="mt-2 text-sm font-semibold text-ink-soft" aria-live="polite">
            {loading && tenders.length === 0 ? "Chargement…" : `${total} ${total > 1 ? "appels d'offres" : "appel d'offres"}`}
          </p>
        </div>
      )}

      <div className="mt-3 space-y-4">
        {tenders.map((tender) => (
          <TenderItem key={tender.id} tender={tender} source={sourceById.get(tender.source)} />
        ))}
      </div>

      {!loading && !error && tenders.length === 0 && (
        <div className="mt-4 rounded-xl border border-dashed border-line bg-white p-8 text-center">
          <p className="font-head text-lg font-bold text-ink">Rien pour le moment</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-soft">
            {query && "Aucun appel d'offres ne correspond à cette recherche."}
            {!query && tab === "mes-sources" && "Tu ne suis aucune source pour le moment, ou elles n'ont pas d'appel d'offres actif."}
            {!query && tab === "enregistres" && "Tu n'as encore rien enregistré. Utilise « Enregistrer » sur un appel d'offres pour le retrouver ici."}
            {!query && (tab === "pour-toi" || tab === "tous") && "Aucun appel d'offres actif ne correspond à ces critères. Nous en collectons chaque jour."}
          </p>
          {tab === "mes-sources" && (
            <a href="/sources" className="mt-4 inline-flex min-h-11 items-center px-4 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime">
              Choisir des sources à suivre
            </a>
          )}
          {tab === "pour-toi" && !query && (
            <button
              type="button"
              onClick={() => {
                setTab("tous");
                setFilters(NO_FILTERS);
              }}
              className="mt-4 min-h-11 cursor-pointer rounded px-4 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime"
            >
              Voir tous les appels d'offres
            </button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}{" "}
          <button type="button" onClick={() => void load(page, tenders.length === 0)} className="cursor-pointer font-semibold underline">
            Réessayer
          </button>
        </p>
      )}

      <div ref={sentinelRef} aria-hidden="true" className="h-1" />
      {loading && tenders.length > 0 && (
        <div className="flex justify-center py-6">
          <LoaderCircle className="h-6 w-6 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )}
    </AppLayout>
  );
}
