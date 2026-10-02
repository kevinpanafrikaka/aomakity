import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import ShareSheet from "../components/ShareSheet";
import { ExternalLink, LoaderCircle, Share2 } from "lucide-react";
import TenderItem from "../components/TenderItem";
import { SourceAvatar } from "../components/SourceBadge";
import VerifiedBadge from "../components/icons/VerifiedBadge";
import { MIN_COUNT_DISPLAY, fetchSource, fetchSources, fetchTenders, rememberNext, toggleFollow, type SourceProfile, type TenderCard } from "../lib/api";
import { useEmbedded } from "../lib/embedded";
import { DownloadsIcon, ViewsIcon } from "../components/icons/InteractionIcons";
import FilterBar, { NO_FILTERS, type FeedFilters } from "../components/app/FilterBar";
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
export function ago(sql: string | null): string | null {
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

// Sur la page d'une source, pas de classement par pertinence : le tri par défaut est « Plus récents » (date de publication).
const SOURCE_FILTERS: FeedFilters = { ...NO_FILTERS, sort: "recent" };

export function SourceDetailPage() {
  const { slug = "" } = useParams();
  const [source, setSource] = useState<SourceProfile | null | undefined>(undefined);
  const [tenders, setTenders] = useState<TenderCard[]>([]);
  const [total, setTotal] = useState(0);
  const [week, setWeek] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [filters, setFilters] = useState<FeedFilters>(SOURCE_FILTERS);
  const [moreAbout, setMoreAbout] = useState(false);
  const navigate = useNavigate();
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  const moreRef = useRef<HTMLDivElement>(null);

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

  // Fil continu : la page suivante se charge dès qu'on approche de la fin de la liste, jusqu'au dernier appel d'offres.
  useEffect(() => {
    const node = moreRef.current;
    if (!node || loading || error || tenders.length >= total) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void load(page + 1, filters);
      },
      { rootMargin: "800px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenders.length, total, loading, error, page, filters]);

  useEffect(() => {
    let cancelled = false;
    setSource(undefined);
    setFilters(SOURCE_FILTERS);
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

  const [allSources, setAllSources] = useState<Map<string, SourceProfile>>(new Map());
  useEffect(() => {
    fetchSources().then((all) => setAllSources(new Map(all.map((s) => [s.id, s])))).catch(() => undefined);
  }, []);
  // Autres sources ayant publié le même avis que celui de cette page (carte conservée d'une autre source, ou doublon masqué).
  const otherSources = (tender: TenderCard): SourceProfile[] =>
    [tender.source, ...(tender.also_sources ? tender.also_sources.split(",") : [])]
      .filter((id) => id !== source?.id)
      .map((id) => allSources.get(id))
      .filter((s): s is SourceProfile => !!s);
  const [shareOpen, setShareOpen] = useState(false);
  const closeShare = useCallback(() => setShareOpen(false), []);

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

  const actions = (compact: boolean) => (
    <>
      <button
        type="button"
        onClick={handleFollow}
        aria-pressed={following}
        className={`cursor-pointer rounded-full text-[15px] font-semibold transition-transform active:scale-[0.97] ${compact ? "h-10 flex-1" : "min-h-11 px-6"} ${
          following ? "border border-line bg-white text-ink hover:border-lime" : "bg-lime text-ink hover:bg-[#9ccc65]"
        }`}
      >
        {following ? "Suivi ✓" : "Suivre"}
      </button>
      {source.url && (
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Visiter le site"
          className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-line text-[15px] font-semibold text-ink hover:border-lime ${compact ? "h-10 w-10" : "min-h-11 px-4"}`}
        >
          {!compact && "Visiter le site"} <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      )}
      <button type="button" onClick={() => setShareOpen(true)} aria-label="Partager cette source" className={`inline-flex cursor-pointer items-center justify-center rounded-full border border-line text-ink hover:border-lime ${compact ? "h-10 w-10" : "h-11 w-11"}`}>
        <Share2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </>
  );
  const checked = ago(source.last_success_at);
  const latest = ago(source.latest_at);
  return (
    <Shell>
      <ShareSheet open={shareOpen} onClose={closeShare} url={`${window.location.origin}/sources/${source.slug}`} title={source.name} text={`${source.name} sur AOMakity`} />
      <a href="/app/monde/sources" className="text-sm font-semibold text-ink-soft underline-offset-4 hover:text-lime hover:underline">
        ← AOM World
      </a>

      <section className="mt-3 rounded-xl border border-line bg-white">
        <div className="px-4 pt-4 sm:px-5 sm:pt-5">
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="shrink-0 rounded-full bg-white p-1 shadow-sm ring-1 ring-line">
              <SourceAvatar source={source} size={64} />
            </span>
            <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <h1 className="flex items-center gap-2 font-head text-2xl font-bold leading-tight text-ink sm:text-3xl">
                  <span className="min-w-0 break-words">{source.name}</span>
                  {source.verified === 1 && <VerifiedBadge className="h-6 w-6 shrink-0" />}
                </h1>
                <p className="mt-0.5 text-[13px] leading-snug text-ink-soft sm:text-sm">
                  {source.verified === 1 ? "Source vérifiée" : "Source"} · {source.managed_by === "makony" ? "gérée par AOMakity" : "gérée par la source"}
                </p>
              </div>
              <div className="hidden shrink-0 items-center gap-2 sm:flex">{actions(false)}</div>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 sm:hidden">{actions(true)}</div>
        </div>
        <div className="px-4 pt-3 sm:px-5">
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
        </div>
        <div className="mt-4 grid grid-cols-3 divide-x divide-line border-t border-line">
          {[
            { v: week ?? "–", l: "cette semaine", accent: true },
            { v: followers, l: followers > 1 ? "abonnés" : "abonné", accent: false },
            { v: source.closed_count ?? "–", l: source.closed_count === 1 ? "clôturé" : "clôturés", accent: false },
          ].map((x) => (
            <div key={x.l} className="px-2 py-3 text-center">
              <p className={`font-head text-3xl font-bold leading-none sm:text-4xl ${x.accent ? "text-[#4f7a22]" : "text-ink"}`}>{x.v}</p>
              <p className="mt-1 text-xs font-semibold text-ink-soft sm:text-sm">{x.l}</p>
            </div>
          ))}
        </div>
          <div className="border-t border-line px-4 py-3 sm:px-5"><p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-soft">
            <span>Dernier AO : <strong className="text-ink">{latest && source.tender_count > 0 ? latest.replace(/^il y a /, "il y a ") : "–"}</strong></span>
            <span>Vérifiée : <strong className="text-ink">{checked ?? "–"}</strong></span>
            <span className="inline-flex items-center gap-1"><ViewsIcon className="h-3.5 w-3.5" /> <strong className="text-ink">{source.total_views >= MIN_COUNT_DISPLAY ? source.total_views : "–"}</strong> vues</span>
            <span className="inline-flex items-center gap-1"><DownloadsIcon className="h-3.5 w-3.5" /> <strong className="text-ink">{source.total_downloads >= MIN_COUNT_DISPLAY ? source.total_downloads : "–"}</strong> téléchargements</span>
          </p>
        </div>
        <div ref={listRef} className="scroll-mt-16 rounded-b-xl border-t border-line bg-[#f7f9f5] px-4 py-3 sm:px-5">
          <h2 className="font-head text-lg font-bold text-ink" aria-live="polite">
            {!(loading && tenders.length === 0) && <span className="mr-1.5 text-[#4f7a22]">{total}</span>}
            {total === 1 ? "Appel d'offres disponible" : "Appels d'offres disponibles"}
          </h2>
          <div className="mt-2">
            <FilterBar filters={filters} onChange={setFilters} noRelevance />
          </div>
        </div>
      </section>

      <div className="mt-4 space-y-4">
        {tenders.map((tender) => (
          <TenderItem key={tender.id} tender={tender} publishedBy={otherSources(tender)} showSimilar={false} />
        ))}
      </div>
      {!loading && !error && tenders.length === 0 && <p className="rounded-xl border border-line bg-white p-5 text-ink-soft">Aucun appel d'offres en cours pour ces critères.</p>}
      {loading && <Loading />}
      {error && <p role="alert" className="mt-4 text-sm text-red-700">Impossible de charger les appels d'offres.</p>}
      {tenders.length < total && !error && <div ref={moreRef} className="h-px" aria-hidden="true" />}
    </Shell>
  );
}
