import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ChevronDown, ExternalLink, LoaderCircle } from "lucide-react";
import TenderItem, { formatDate } from "../components/TenderItem";
import { SourceAvatar } from "../components/SourceBadge";
import VerifiedBadge from "../components/icons/VerifiedBadge";
import { MIN_COUNT_DISPLAY, fetchSource, fetchSources, fetchTenders, rememberNext, toggleFollow, type SourceProfile, type TenderCard } from "../lib/api";
import { DownloadsIcon, ViewsIcon } from "../components/icons/InteractionIcons";
import { useEmbedded } from "../lib/embedded";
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
// sources sans appel d'offres ouvert regroupées dans une section repliable.
export function SourcesListPage({ hideTitle = false, query = "", preloaded = null }: { hideTitle?: boolean; query?: string; preloaded?: SourceProfile[] | null }) {
  const [fetched, setSources] = useState<SourceProfile[] | null>(null);
  const sources = fetched ?? preloaded;
  const [error, setError] = useState(false);
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const [showEmpty, setShowEmpty] = useState(false);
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
  const active = shown.filter((s) => s.tender_count > 0);
  const empty = shown.filter((s) => s.tender_count === 0);

  function row(source: SourceProfile, rank: number | null) {
    const isFollowed = followed[source.slug] ?? source.following ?? false;
    const fresh = ago(source.last_success_at);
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
              <strong className="text-ink">{source.tender_count}</strong> {source.tender_count > 1 ? "AO ouverts" : "AO ouvert"}
              {fresh && ` · ${fresh}`}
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
      <ul className="mt-4 space-y-2">{active.map((s, i) => row(s, i + 1))}</ul>
      {empty.length > 0 && (
        <div className="mt-5">
          <button type="button" onClick={() => setShowEmpty((v) => !v)} aria-expanded={showEmpty} className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-lg px-1 text-left text-sm font-bold text-ink-soft hover:text-ink">
            <span>Sans appel d'offres en ce moment ({empty.length})</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${showEmpty ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {(showEmpty || needle) && <ul className="mt-2 space-y-2">{empty.map((s) => row(s, null))}</ul>}
        </div>
      )}
    </Shell>
  );
}

export function SourceDetailPage() {
  const { slug = "" } = useParams();
  const [source, setSource] = useState<SourceProfile | null | undefined>(undefined);
  const [tenders, setTenders] = useState<TenderCard[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const navigate = useNavigate();
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [busy, setBusy] = useState(false);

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

  async function load(nextPage: number) {
    setLoading(true);
    try {
      const result = await fetchTenders(nextPage, PAGE_SIZE, undefined, [slug]);
      setTenders((current) => (nextPage === 1 ? result.tenders : [...current, ...result.tenders]));
      setTotal(result.total);
      setPage(nextPage);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    setSource(undefined);
    fetchSource(slug)
      .then((found) => {
        if (cancelled) return;
        setSource(found);
        setFollowing(found?.following ?? false);
        setFollowers(found?.follower_count ?? 0);
        if (found) void load(1);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  if (source === null) {
    return (
      <Shell>
        <h1 className="font-head text-2xl font-bold text-ink">Source introuvable</h1>
        <a href="/sources" className="mt-3 inline-block font-semibold text-ink underline underline-offset-4 hover:text-lime">
          Voir toutes les sources
        </a>
      </Shell>
    );
  }
  if (source === undefined) {
    return <Shell>{error ? <p role="alert" className="text-ink-soft">Impossible de charger cette source.</p> : <Loading />}</Shell>;
  }

  const updated = formatDate(source.last_success_at);
  return (
    <Shell>
      <a href="/sources" className="text-sm font-semibold text-ink-soft underline-offset-4 hover:text-lime hover:underline">
        ← Toutes les sources
      </a>
      <section className="mt-4 rounded-xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <SourceAvatar source={source} size={56} />
          <div>
            <h1 className="flex items-center gap-2 font-head text-2xl font-bold text-ink">
              {source.name}
              {source.verified === 1 && <VerifiedBadge className="h-6 w-6" />}
            </h1>
            <p className="text-sm text-ink-soft">
              {source.managed_by === "makony" ? "Fiche gérée par AOMakity" : "Fiche gérée par la source"}
            </p>
          </div>
        </div>
        {source.description && <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">{source.description}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleFollow}
            aria-pressed={following}
            className={`min-h-11 cursor-pointer rounded px-5 text-[15px] font-semibold transition-transform active:scale-[0.97] ${
              following ? "border border-line bg-white text-ink hover:border-lime" : "bg-lime text-ink hover:bg-[#9ccc65]"
            }`}
          >
            {following ? "Suivi" : "Suivre"}
          </button>
          {followers >= MIN_COUNT_DISPLAY && <span className="text-sm font-semibold text-ink-soft">{followers} abonnés</span>}
        </div>
        {(source.total_views >= MIN_COUNT_DISPLAY || source.total_downloads >= MIN_COUNT_DISPLAY) && (
          <p className="mt-3 flex flex-wrap items-center gap-x-4 text-xs font-semibold text-ink-soft">
            {source.total_views >= MIN_COUNT_DISPLAY && (
              <span className="inline-flex items-center gap-1.5">
                <ViewsIcon className="h-4 w-4" /> {source.total_views} vues
              </span>
            )}
            {source.total_downloads >= MIN_COUNT_DISPLAY && (
              <span className="inline-flex items-center gap-1.5">
                <DownloadsIcon className="h-4 w-4" /> {source.total_downloads} téléchargements
              </span>
            )}
          </p>
        )}
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm">
          <div>
            <dt className="text-ink-soft">Appels d'offres actifs</dt>
            <dd className="font-head text-xl font-bold text-ink">{source.tender_count}</dd>
          </div>
          <div>
            <dt className="text-ink-soft">Dernière collecte</dt>
            <dd className="font-semibold text-ink">{updated ?? "—"}</dd>
          </div>
        </dl>
        {source.url && (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline underline-offset-4 hover:text-lime"
          >
            Visiter le site de la source
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      </section>

      <h2 className="mt-8 font-head text-xl font-bold text-ink">Appels d'offres de cette source</h2>
      <div className="mt-4 space-y-4">
        {tenders.map((tender) => (
          <TenderItem key={tender.id} tender={tender} />
        ))}
      </div>
      {loading && <Loading />}
      {error && <p role="alert" className="mt-4 text-sm text-red-700">Impossible de charger les appels d'offres.</p>}
      {!loading && tenders.length < total && (
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => void load(page + 1)}
            className="min-h-11 cursor-pointer rounded-md border border-line bg-white px-6 text-[15px] font-semibold text-ink hover:border-lime"
          >
            Voir plus
          </button>
        </div>
      )}
    </Shell>
  );
}
