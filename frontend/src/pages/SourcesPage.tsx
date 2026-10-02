import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { CalendarClock, ExternalLink, ListChecks, LoaderCircle, Share2, Users } from "lucide-react";
import TenderItem from "../components/TenderItem";
import { SourceAvatar } from "../components/SourceBadge";
import VerifiedBadge from "../components/icons/VerifiedBadge";
import { MIN_COUNT_DISPLAY, fetchSource, fetchSources, fetchTenders, rememberNext, toggleFollow, type SourceProfile, type TenderCard } from "../lib/api";
import { useEmbedded } from "../lib/embedded";
import { DownloadsIcon, ViewsIcon } from "../components/icons/InteractionIcons";
import FilterBar, { NO_FILTERS, type FeedFilters } from "../components/app/FilterBar";
import { HeroTiles } from "../components/app/HeroParts";
import { useNavigate } from "react-router-dom";

// Fiches publiques des sources : chaque source de AOMakity a la sienne (créée et gérée par AOMakity, sans compte
// utilisateur). Pas de connexion requise : la provenance d'un appel d'offres n'est pas un secret.

const PAGE_SIZE = 10;
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Shell({ children }: { children: React.ReactNode }) {
  if (useEmbedded()) return <div className="pb-6">{children}</div>;
  return (
    <div className="min-h-screen bg-[#f7f9f5]">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink">
            AOMakity<span className="text-lime">.</span>
          </a>
          <a href="/app" className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
            Mon espace
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-8">{children}</main>
    </div>
  );
}

function Loading() {
  return (
    <div className="flex justify-center py-20">
      <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
    </div>
  );
}

// « il y a 2 h » à partir d'une date SQL UTC (« AAAA-MM-JJ hh:mm:ss »).
function ago(sql: string | null): string | null {
  if (!sql) return null;
  const t = Date.parse(`${sql.replace(" ", "T")}Z`);
  if (Number.isNaN(t)) return null;
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 2) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 60 * 24) return `il y a ${Math.round(min / 60)} h`;
  return `il y a ${Math.round(min / 1440)} j`;
}

// Liste des sources (02/10/2026, demande de Kevin) : lignes compactes classées par nombre d'appels d'offres, bouton « Suivre » sur chaque ligne,
// sources sans appel d'offres ouvert à la fin de la même liste (sans rang).
export function SourcesListPage({ hideTitle = false, query = "", preloaded = null }: { hideTitle?: boolean; query?: string; preloaded?: SourceProfile[] | null }) {
  const [fetched, setSources] = useState<SourceProfile[] | null>(null);
  const sources = fetched ?? preloaded;
  const [error, setError] = useState(false);
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const navigate = useNavigate();

  useEffect(() => {
    if (preloaded) return; // déjà chargées par AOM World : pas de nouvel appel ni de rotation de chargement
    fetchSources().then(setSources).catch(() => setError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggle(slug: string, current: boolean) {
    setFollowed((m) => ({ ...m, [slug]: !current })); // réponse immédiate, annulée en cas d'échec
    try {
      const result = await toggleFollow(slug);
      if (result === null) {
        setFollowed((m) => ({ ...m, [slug]: current }));
        rememberNext("/app/monde/sources");
        navigate("/inscription");
        return;
      }
      setFollowed((m) => ({ ...m, [slug]: result }));
    } catch {
      setFollowed((m) => ({ ...m, [slug]: current }));
    }
  }

  const needle = query.trim().length >= 2 ? norm(query.trim()) : "";
  const shown = [...(sources ?? [])]
    .sort((a, b) => b.tender_count - a.tender_count || a.name.localeCompare(b.name, "fr"))
    .filter((s) => !needle || norm(`${s.name} ${s.description ?? ""}`).includes(needle));

  function row(source: SourceProfile, rank: number | null) {
    const isFollowed = followed[source.slug] ?? source.following ?? false;
    const fresh = ago(source.latest_at); // dernier avis arrivé chez AOMakity (et non la dernière vérification du site)
    return (
      <li key={source.slug} className="flex items-center gap-2 rounded-xl border border-line bg-white p-2.5 pr-3 hover:border-lime">
        <a href={`/sources/${source.slug}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1">
          <span className="w-5 shrink-0 text-center font-head text-sm font-bold text-ink-soft">{rank ?? ""}</span>
          <SourceAvatar source={source} size={44} />
          <span className="min-w-0">
            <span className="flex items-center gap-1 font-bold text-ink">
              <span className="truncate">{source.name}</span>
              {source.verified === 1 && <VerifiedBadge />}
            </span>
            <span className="block truncate text-[13px] text-ink-soft">
              <strong className="text-ink">{source.tender_count}</strong> AO en cours
              {fresh && source.tender_count > 0 && ` · dernier ${fresh}`}
            </span>
          </span>
        </a>
        <button
          type="button"
          onClick={() => void toggle(source.slug, isFollowed)}
          aria-pressed={isFollowed}
          className={`min-h-10 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold transition-transform active:scale-[0.97] ${
            isFollowed ? "border border-line bg-white text-ink hover:border-lime" : "bg-lime text-ink hover:bg-[#9ccc65]"
          }`}
        >
          {isFollowed ? "Suivi ✓" : "Suivre"}
        </button>
      </li>
    );
  }

  return (
    <Shell>
      {!hideTitle && (
        <>
          <h1 className="font-head text-3xl font-bold text-ink">Nos sources</h1>
          <p className="mt-1.5 text-ink-soft">
            AOMakity rassemble les appels d'offres publiés par ces organismes. Chacun a sa fiche, pour savoir d'où vient chaque annonce.
          </p>
        </>
      )}
      {error && <p role="alert" className="mt-6 text-ink-soft">Impossible de charger les sources. Réessaie dans un instant.</p>}
      {!sources && !error && <Loading />}
      {sources && shown.length === 0 && <p className="mt-6 rounded-xl border border-line bg-white p-5 text-ink-soft">Aucune source ne correspond à « {query.trim()} ».</p>}
      <ul className="mt-4 space-y-2">{shown.map((s, i) => row(s, i + 1))}</ul>
    </Shell>
  );
}

export function SourceDetailPage() {
  const { slug = "" } = useParams();
  const [source, setSource] = useState<SourceProfile | null | undefined>(undefined);
  const [tenders, setTenders] = useState<TenderCard[]>([]);
  const [total, setTotal] = useState(0);
  const [week, setWeek] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [filters, setFilters] = useState<FeedFilters>(NO_FILTERS);
  const [moreAbout, setMoreAbout] = useState(false);
  const [shared, setShared] = useState(false);
  const navigate = useNavigate();
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  async function handleFollow() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await toggleFollow(slug);
      if (result === null) {
        rememberNext(`/sources/${slug}`);
        navigate("/inscription");
        return;
      }
      setFollowing(result);
      setFollowers((n) => Math.max(0, n + (result ? 1 : -1)));
    } catch {
      // échec réseau : l'état ne change pas
    } finally {
      setBusy(false);
    }
  }

  async function load(nextPage: number, current: FeedFilters) {
    const mine = ++seq.current;
    setLoading(true);
    setError(false);
    try {
      const result = await fetchTenders(
        nextPage,
        PAGE_SIZE,
        { sectors: current.sector ? [current.sector] : [], regions: current.region ? [current.region] : [], marketTypes: current.type ? [current.type] : [] },
        [slug],
        {
          sort: current.sort === "auto" ? "recent" : current.sort,
          deadlineWithin: current.deadline === "7" || current.deadline === "30" ? Number(current.deadline) : undefined,
          publishedWithin: current.published === "today" ? 0 : undefined,
          includeClosed: current.deadline === "closed",
        }
      );
      if (mine !== seq.current) return;
      setTenders((previous) => (nextPage === 1 ? result.tenders : [...previous, ...result.tenders]));
      setTotal(result.total);
      setPage(nextPage);
    } catch {
      if (mine === seq.current) setError(true);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    setSource(undefined);
    setFilters(NO_FILTERS);
    fetchSource(slug)
      .then((found) => {
        if (cancelled) return;
        setSource(found);
        setFollowing(found?.following ?? false);
        setFollowers(found?.follower_count ?? 0);
        if (found) {
          fetchTenders(1, 1, undefined, [slug], { publishedWithin: 7 }).then((r) => !cancelled && setWeek(r.total)).catch(() => undefined);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (source) void load(1, filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.slug, filters]);

  function toList(next?: FeedFilters) {
    if (next) setFilters(next);
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function share() {
    const url = `${window.location.origin}/sources/${slug}`;
    try {
      if (navigator.share) await navigator.share({ title: source?.name ?? "AOMakity", url });
      else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        setTimeout(() => setShared(false), 2000);
      }
    } catch {
      // partage annulé
    }
  }

  if (source === null) {
    return (
      <Shell>
        <h1 className="font-head text-2xl font-bold text-ink">Source introuvable</h1>
        <a href="/app/monde/sources" className="mt-3 inline-block font-semibold text-ink underline underline-offset-4 hover:text-lime">
          Voir toutes les sources
        </a>
      </Shell>
    );
  }
  if (source === undefined) {
    return <Shell>{error ? <p role="alert" className="text-ink-soft">Impossible de charger cette source.</p> : <Loading />}</Shell>;
  }

  const checked = ago(source.last_success_at);
  const latest = ago(source.latest_at);
  return (
    <Shell>
      <a href="/app/monde/sources" className="text-sm font-semibold text-ink-soft underline-offset-4 hover:text-lime hover:underline">
        ← Sources
      </a>

      <section className="mt-3 overflow-hidden rounded-xl border border-line bg-white">
        <div className="relative h-20 overflow-hidden bg-gradient-to-br from-[#dcecc2] via-[#eef6e0] to-white sm:h-24" aria-hidden="true">
          <svg className="absolute -right-10 -top-16 h-52 w-52 text-lime/50" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="1.2">
            <circle cx="100" cy="100" r="95" />
            <circle cx="100" cy="100" r="70" />
            <circle cx="100" cy="100" r="45" />
            <ellipse cx="100" cy="100" rx="95" ry="38" />
            <ellipse cx="100" cy="100" rx="38" ry="95" />
          </svg>
        </div>
        <div className="px-4 pb-4 sm:px-5">
          <div className="-mt-9 flex items-end gap-3">
            <span className="rounded-full bg-white p-1 shadow-sm ring-1 ring-line">
              <SourceAvatar source={source} size={72} />
            </span>
          </div>
          <h1 className="mt-2 flex items-center gap-2 font-head text-2xl font-bold leading-tight text-ink sm:text-3xl">
            {source.name}
            {source.verified === 1 && <VerifiedBadge className="h-6 w-6" />}
          </h1>
          <p className="text-sm text-ink-soft">
            {source.verified === 1 ? "Source vérifiée" : "Source"} · {source.managed_by === "makony" ? "fiche gérée par AOMakity" : "fiche gérée par la source"}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleFollow}
              aria-pressed={following}
              className={`min-h-11 cursor-pointer rounded-full px-6 text-[15px] font-semibold transition-transform active:scale-[0.97] ${
                following ? "border border-line bg-white text-ink hover:border-lime" : "bg-lime text-ink hover:bg-[#9ccc65]"
              }`}
            >
              {following ? "Suivi ✓" : "Suivre"}
            </button>
            {source.url && (
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-4 text-[15px] font-semibold text-ink hover:border-lime">
                Visiter le site <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
            <button type="button" onClick={() => void share()} aria-label="Partager cette source" className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-line text-ink hover:border-lime">
              <Share2 className="h-4 w-4" aria-hidden="true" />
            </button>
            {shared && <span className="text-sm font-semibold text-[#4f7a22]">Lien copié</span>}
          </div>
        </div>
        <div className="border-t border-line px-4 py-3 sm:px-5">
          <HeroTiles
            tiles={[
              { key: "open", icon: ListChecks, value: source.tender_count, label: "AO en cours", short: "en cours", active: filters.sort === "auto" && !filters.deadline, urgent: false, onClick: () => toList(NO_FILTERS) },
              { key: "followers", icon: Users, value: followers, label: followers > 1 ? "abonnés" : "abonné", short: "abonnés", active: false, urgent: false, info: true, onClick: () => undefined },
              { key: "week", icon: CalendarClock, value: week ?? undefined, label: "publiés cette semaine", short: "7 jours", active: filters.sort === "recent" && filters.published === "", urgent: false, onClick: () => toList({ ...NO_FILTERS, sort: "recent" }) },
            ]}
          />
        </div>
        <div className="border-t border-line px-4 py-3 sm:px-5">
          {source.description && (
            <>
              <p className={`text-[15px] leading-relaxed text-ink-soft ${moreAbout ? "" : "line-clamp-3"}`}>{source.description}</p>
              {source.description.length > 180 && (
                <button type="button" onClick={() => setMoreAbout((v) => !v)} className="mt-1 cursor-pointer text-sm font-bold text-[#4f7a22] hover:underline">
                  {moreAbout ? "Voir moins" : "… Voir plus"}
                </button>
              )}
            </>
          )}
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-3 sm:grid-cols-4">
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Dernier AO</dt>
              <dd className="mt-0.5 text-sm font-bold text-ink">{latest && source.tender_count > 0 ? latest.replace(/^il y a /, "Il y a ") : "–"}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Dernière vérification</dt>
              <dd className="mt-0.5 text-sm font-bold text-ink">{checked ? checked.replace(/^il y a /, "Il y a ") : "–"}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-ink-soft"><ViewsIcon className="h-3.5 w-3.5" /> Vues</dt>
              <dd className="mt-0.5 text-sm font-bold text-ink">{source.total_views >= MIN_COUNT_DISPLAY ? source.total_views : "–"}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-ink-soft"><DownloadsIcon className="h-3.5 w-3.5" /> Téléchargements</dt>
              <dd className="mt-0.5 text-sm font-bold text-ink">{source.total_downloads >= MIN_COUNT_DISPLAY ? source.total_downloads : "–"}</dd>
            </div>
          </dl>
        </div>
      </section>

      <div ref={listRef} className="mt-5 scroll-mt-16">
        <h2 className="font-head text-xl font-bold text-ink">Appels d'offres de cette source</h2>
        <div className="mt-2">
          <FilterBar filters={filters} onChange={setFilters} />
        </div>
        <p className="mt-2 text-sm font-semibold text-ink-soft" aria-live="polite">
          {loading && tenders.length === 0 ? "Chargement…" : `${total} ${total > 1 ? "appels d'offres" : "appel d'offres"}`}
        </p>
      </div>
      <div className="mt-3 space-y-4">
        {tenders.map((tender) => (
          <TenderItem key={tender.id} tender={tender} />
        ))}
      </div>
      {!loading && !error && tenders.length === 0 && <p className="rounded-xl border border-line bg-white p-5 text-ink-soft">Aucun appel d'offres en cours pour ces critères.</p>}
      {loading && <Loading />}
      {error && <p role="alert" className="mt-4 text-sm text-red-700">Impossible de charger les appels d'offres.</p>}
      {!loading && tenders.length < total && (
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => void load(page + 1, filters)}
            className="min-h-11 cursor-pointer rounded-md border border-line bg-white px-6 text-[15px] font-semibold text-ink hover:border-lime"
          >
            {`Afficher ${Math.min(PAGE_SIZE, total - tenders.length)} appels d'offres de plus (${total - tenders.length} restants)`}
          </button>
        </div>
      )}
    </Shell>
  );
}
