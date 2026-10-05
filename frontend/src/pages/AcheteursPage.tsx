import { useCallback, useEffect, useRef, useState } from "react";
import { useEmbedded } from "../lib/embedded";
import { useNavigate, useParams } from "react-router-dom";
import { Briefcase, ExternalLink, Flag, LoaderCircle, Mail, MapPin, Phone, Share2, Tag } from "lucide-react";
import TenderItem, { formatDate } from "../components/TenderItem";
import ShareSheet from "../components/ShareSheet";
import FilterBar, { NO_FILTERS, type FeedFilters } from "../components/app/FilterBar";
import { DownloadsIcon, ViewsIcon } from "../components/icons/InteractionIcons";
import { ago } from "./SourcesPage";
import { SourceAvatar } from "../components/SourceBadge";
import VerifiedBadge from "../components/icons/VerifiedBadge";
import {
  MIN_COUNT_DISPLAY,
  alsoSourceProfiles,
  fetchBuyer,
  fetchBuyers,
  fetchSources,
  fetchTenders,
  type SourceProfile,
  rememberNext,
  reportBuyer,
  toggleBuyerFollow,
  type BuyerDetail,
  type BuyerProfile,
  type TenderCard,
} from "../lib/api";

// Fiches publiques des émetteurs : chaque émetteur a la sienne, créée et gérée par AOMakity (sans compte). Les chiffres sont
// calculés à partir des avis ; les contacts sont ceux que l'émetteur a lui-même publiés dans ses avis, avec l'avis d'origine.
const PAGE_SIZE = 10;
const KIND_LABEL: Record<BuyerProfile["kind"], string> = {
  public: "Institution publique",
  bailleur: "Bailleur de fonds",
  ong: "ONG ou association",
  prive: "Entreprise privée",
};
const KIND_SHORT: Record<BuyerProfile["kind"], string> = { public: "Public", bailleur: "Bailleur", ong: "ONG", prive: "Privé" };
export const KIND_FILTERS: Array<[BuyerProfile["kind"], string]> = [
  ["public", "Publics"],
  ["bailleur", "Bailleurs"],
  ["ong", "ONG"],
  ["prive", "Privés"],
];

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

const Loading = () => (
  <div className="flex justify-center py-20">
    <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
  </div>
);

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Liste des émetteurs (02/10/2026, demande de Kevin) : même principe que la liste des sources — une ligne par émetteur, classés par nombre d'AO en cours,
// bouton « Suivre » sur chaque ligne — avec un filtre par type (public, bailleur, ONG, privé).
export function BuyersListPage({
  hideTitle = false,
  query = "",
  preloaded = null,
  kind: kindProp,
  onKindChange,
  hideKindButtons = false,
}: {
  hideTitle?: boolean;
  query?: string;
  preloaded?: BuyerProfile[] | null;
  // Filtre par type contrôlé depuis l'extérieur (04/10/2026, carte d'AOM World) : quand fourni avec
  // hideKindButtons, les pastilles Publics/Bailleurs/ONG/Privés ne sont pas dessinées ici (la carte
  // d'en-tête les montre à leur place) mais le filtre de la liste reste piloté par ce couple de props.
  kind?: BuyerProfile["kind"];
  onKindChange?: (kind: BuyerProfile["kind"]) => void;
  hideKindButtons?: boolean;
}) {
  const [fetched, setBuyers] = useState<BuyerProfile[] | null>(null);
  const buyers = fetched ?? preloaded;
  const [error, setError] = useState(false);
  const [kindState, setKindState] = useState<BuyerProfile["kind"]>("public"); // « Publics » est le filtre par défaut
  const kind = kindProp ?? kindState;
  const setKind = onKindChange ?? setKindState;
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const navigate = useNavigate();
  useEffect(() => {
    if (preloaded) return;
    fetchBuyers().then(setBuyers).catch(() => setError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggle(slug: string, current: boolean) {
    setFollowed((m) => ({ ...m, [slug]: !current })); // réponse immédiate, annulée en cas d'échec
    try {
      const result = await toggleBuyerFollow(slug);
      if (result === null) {
        setFollowed((m) => ({ ...m, [slug]: current }));
        rememberNext("/app/monde/acheteurs");
        navigate("/inscription");
        return;
      }
      setFollowed((m) => ({ ...m, [slug]: result }));
    } catch {
      setFollowed((m) => ({ ...m, [slug]: current }));
    }
  }

  const needle = query.trim().length >= 2 ? norm(query.trim()) : "";
  const sorted = [...(buyers ?? [])].sort((a, b) => b.open_count - a.open_count || a.name.localeCompare(b.name, "fr"));
  const counts = (k: BuyerProfile["kind"]) => sorted.filter((b) => b.kind === k).length;
  // Pendant une recherche, tous les types sont cherchés (sinon un bailleur serait introuvable depuis « Publics »).
  const shown = sorted.filter((b) => (needle ? norm(`${b.name} ${b.description ?? ""}`).includes(needle) : b.kind === kind));

  return (
    <Shell>
      {!hideTitle && (
        <>
          <h1 className="font-head text-3xl font-bold text-ink">Les émetteurs</h1>
          <p className="mt-1.5 text-ink-soft">Les organisations qui lancent les appels d'offres. Chacune a sa fiche : ses avis, ce qu'elle achète et ses contacts.</p>
        </>
      )}
      {error && <p role="alert" className="mt-6 text-ink-soft">Impossible de charger les émetteurs. Réessaie dans un instant.</p>}
      {!buyers && !error && <Loading />}
      {buyers && !hideKindButtons && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Type d'émetteur">
          {KIND_FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setKind(value)}
              aria-pressed={!needle && kind === value}
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-sm font-semibold ${
                !needle && kind === value ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-lime"
              }`}
            >
              {label} <span className={!needle && kind === value ? "text-white/70" : "text-ink-soft"}>{counts(value)}</span>
            </button>
          ))}
        </div>
      )}
      {buyers && shown.length === 0 && <p className="mt-4 rounded-xl border border-line bg-white p-5 text-ink-soft">Aucun émetteur ne correspond{needle ? ` à « ${query.trim()} »` : ""}.</p>}
      <ul className="mt-3 space-y-2">
        {shown.map((b, i) => {
          const isFollowed = followed[b.slug] ?? b.following ?? false;
          const fresh = ago(b.latest_at ?? null);
          return (
            <li key={b.id} className="flex items-center gap-2 rounded-xl border border-line bg-white p-2.5 pr-3 hover:border-lime">
              <a href={`/acheteurs/${b.slug}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1">
                <span className="w-5 shrink-0 text-center font-head text-sm font-bold text-ink-soft">{i + 1}</span>
                <SourceAvatar source={{ accent_color: b.accent_color, initials: b.initials, name: b.name, logo_url: b.logo_url }} size={44} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1 font-bold text-ink">
                    <span className="truncate">{b.name}</span>
                    {b.verified === 1 && <VerifiedBadge />}
                  </span>
                  <span className="block truncate text-[13px] text-ink-soft">
                    {KIND_SHORT[b.kind]} · <strong className="text-ink">{b.open_count}</strong> AO en cours
                    {fresh && b.open_count > 0 && <span className="hidden sm:inline"> · dernier {fresh}</span>}
                  </span>
                </span>
              </a>
              <button
                type="button"
                onClick={() => void toggle(b.slug, isFollowed)}
                aria-pressed={isFollowed}
                className={`min-h-10 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold transition-transform active:scale-[0.97] ${
                  isFollowed ? "border border-line bg-white text-ink hover:border-lime" : "bg-lime text-ink hover:bg-[#9ccc65]"
                }`}
              >
                {isFollowed ? "Suivi ✓" : "Suivre"}
              </button>
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}

function ReportBox({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function send() {
    setState("sending");
    const result = await reportBuyer(slug, text).catch(() => ({ ok: false, message: "Impossible d'envoyer le signalement" }));
    setState(result.ok ? "done" : "error");
    setMessage(result.message ?? "");
  }

  if (state === "done") return <p className="mt-3 text-sm font-semibold text-[#4f7a22]">Merci, nous vérifions cette information.</p>;
  return (
    <div className="mt-3">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
          <Flag className="h-4 w-4" aria-hidden="true" /> Signaler une erreur
        </button>
      ) : (
        <div className="space-y-2">
          <label htmlFor="report-text" className="text-sm font-semibold text-ink">Qu'est-ce qui est faux ?</label>
          <textarea
            id="report-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={300}
            rows={3}
            className="w-full rounded-lg border border-line bg-white p-3 text-[15px] text-ink focus:outline-2 focus:outline-lime"
            placeholder="Par exemple : ce numéro n'est plus celui de cet émetteur"
          />
          {state === "error" && <p role="alert" className="text-sm text-red-700">{message}</p>}
          <button
            type="button"
            onClick={send}
            disabled={text.trim().length < 5 || state === "sending"}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-ink px-5 text-sm font-bold text-white disabled:opacity-50"
          >
            Envoyer
          </button>
        </div>
      )}
    </div>
  );
}

// Sur la fiche d'un émetteur, comme sur celle d'une source : tri par défaut « Plus récents », pas de classement par pertinence.
const BUYER_FILTERS: FeedFilters = { ...NO_FILTERS, sort: "recent" };

export function BuyerDetailPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<BuyerDetail | null | undefined>(undefined);
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [busy, setBusy] = useState(false);
  const [tenders, setTenders] = useState<TenderCard[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [filters, setFilters] = useState<FeedFilters>(BUYER_FILTERS);
  const [week, setWeek] = useState<number | null>(null);
  const [moreAbout, setMoreAbout] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const closeShare = useCallback(() => setShareOpen(false), []);
  const [sources, setSources] = useState<SourceProfile[]>([]);
  const seq = useRef(0);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchSources().then(setSources).catch(() => undefined);
  }, []);
  const sourceById = new Map(sources.map((s) => [s.id, s]));

  async function load(nextPage: number, current: FeedFilters) {
    const mine = ++seq.current;
    setLoading(true);
    setError(false);
    try {
      const result = await fetchTenders(
        nextPage,
        PAGE_SIZE,
        { sectors: current.sector ? [current.sector] : [], regions: current.region ? [current.region] : [], marketTypes: current.type ? [current.type] : [] },
        undefined,
        {
          buyers: [slug],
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
    setDetail(undefined);
    setFilters(BUYER_FILTERS);
    setWeek(null);
    fetchBuyer(slug)
      .then((found) => {
        if (cancelled) return;
        setDetail(found);
        setFollowing(found?.buyer.following ?? false);
        setFollowers(found?.buyer.follower_count ?? 0);
        if (found) fetchTenders(1, 1, undefined, undefined, { buyers: [slug], publishedWithin: 7 }).then((r) => !cancelled && setWeek(r.total)).catch(() => undefined);
      })
      .catch(() => !cancelled && setDetail(null));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (detail) void load(1, filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail?.buyer.slug, filters]);

  // Fil continu : la page suivante se charge en approchant de la fin de la liste.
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

  // Clic sur un chip « Ce qu'il achète » : pivote le fil d'AO de cet émetteur (juste en dessous) sur ce filtre, via le
  // même état `filters` que la FilterBar — un second clic sur le chip déjà actif retire le filtre.
  function toggleStat(key: "sector" | "region" | "type", value: string) {
    setFilters((f) => ({ ...f, [key]: f[key] === value ? "" : value }));
  }

  async function follow() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await toggleBuyerFollow(slug);
      if (result === null) {
        rememberNext(`/acheteurs/${slug}`);
        navigate("/inscription");
        return;
      }
      setFollowing(result);
      setFollowers((n) => Math.max(0, n + (result ? 1 : -1)));
    } finally {
      setBusy(false);
    }
  }

  if (detail === undefined) return <Shell><Loading /></Shell>;
  if (detail === null) {
    return (
      <Shell>
        <p className="text-ink-soft">Cette fiche n'existe pas ou n'est pas encore publique.</p>
        <a href="/app/monde/acheteurs" className="mt-3 inline-block font-semibold text-ink underline">Voir les émetteurs</a>
      </Shell>
    );
  }
  const { buyer, stats, contacts, withheld } = detail;
  const emails = contacts.filter((c) => c.kind === "email");
  const phones = contacts.filter((c) => c.kind === "phone");
  const first = formatDate(buyer.first_at);
  const latest = ago(buyer.latest_at ?? null);
  const relays = detail.sources.map((r) => sources.find((s) => s.slug === r.slug)).filter((s): s is SourceProfile => !!s);

  const actions = (compact: boolean) => (
    <>
      <button
        type="button"
        onClick={follow}
        disabled={busy}
        aria-pressed={following}
        className={`cursor-pointer rounded-full text-[15px] font-semibold transition-transform active:scale-[0.97] ${compact ? "h-10 flex-1" : "min-h-11 px-6"} ${
          following ? "border border-line bg-white text-ink hover:border-lime" : "bg-lime text-ink hover:bg-[#9ccc65]"
        }`}
      >
        {following ? "Suivi ✓" : "Suivre"}
      </button>
      {buyer.website && (
        <a
          href={buyer.website}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Visiter le site"
          className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-line text-[15px] font-semibold text-ink hover:border-lime ${compact ? "h-10 w-10" : "min-h-11 px-4"}`}
        >
          {!compact && "Visiter le site"} <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      )}
      <button type="button" onClick={() => setShareOpen(true)} aria-label="Partager cet émetteur" className={`inline-flex cursor-pointer items-center justify-center rounded-full border border-line text-ink hover:border-lime ${compact ? "h-10 w-10" : "h-11 w-11"}`}>
        <Share2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </>
  );

  return (
    <Shell>
      <ShareSheet open={shareOpen} onClose={closeShare} url={`${window.location.origin}/acheteurs/${buyer.slug}`} title={buyer.name} text={`${buyer.name} sur AOMakity`} />
      <a href="/app/monde/acheteurs" className="text-sm font-semibold text-ink-soft underline-offset-4 hover:text-lime hover:underline">
        ← AOM World
      </a>

      <section className="mt-3 rounded-xl border border-line bg-white">
        <div className="px-4 pt-4 sm:px-5 sm:pt-5">
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="shrink-0 rounded-full bg-white p-1 shadow-sm ring-1 ring-line">
              <SourceAvatar source={{ accent_color: buyer.accent_color, initials: buyer.initials, name: buyer.name, logo_url: buyer.logo_url }} size={64} />
            </span>
            <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <h1 className="flex items-center gap-2 font-head text-2xl font-bold leading-tight text-ink sm:text-3xl">
                  <span className="min-w-0 break-words">{buyer.name}</span>
                  {buyer.verified === 1 && <VerifiedBadge className="h-6 w-6 shrink-0" />}
                </h1>
                <p className="mt-0.5 text-[13px] leading-snug text-ink-soft sm:text-sm">
                  {KIND_LABEL[buyer.kind]} · {buyer.managed_by === "makony" ? "fiche gérée par AOMakity" : "fiche gérée par l'émetteur"}
                </p>
              </div>
              <div className="hidden shrink-0 items-center gap-2 sm:flex">{actions(false)}</div>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 sm:hidden">{actions(true)}</div>
        </div>
        {buyer.description && (
          <div className="px-4 pt-3 sm:px-5">
            <p className={`text-[15px] leading-relaxed text-ink-soft ${moreAbout ? "" : "line-clamp-3"}`}>{buyer.description}</p>
            {buyer.description.length > 180 && (
              <button type="button" onClick={() => setMoreAbout((v) => !v)} className="mt-1 cursor-pointer text-sm font-bold text-[#4f7a22] hover:underline">
                {moreAbout ? "Voir moins" : "… Voir plus"}
              </button>
            )}
          </div>
        )}
        <div className="mt-4 grid grid-cols-3 divide-x divide-line border-t border-line">
          {[
            { v: week ?? "–", l: "cette semaine", accent: true },
            { v: followers, l: followers > 1 ? "abonnés" : "abonné", accent: false },
            { v: buyer.closed_count ?? "–", l: buyer.closed_count === 1 ? "clôturé" : "clôturés", accent: false },
          ].map((x) => (
            <div key={x.l} className="px-2 py-3 text-center">
              <p className={`font-head text-3xl font-bold leading-none sm:text-4xl ${x.accent ? "text-[#4f7a22]" : "text-ink"}`}>{x.v}</p>
              <p className="mt-1 text-xs font-semibold text-ink-soft sm:text-sm">{x.l}</p>
            </div>
          ))}
        </div>
        <div className="border-t border-line px-4 py-3 sm:px-5">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-soft">
            <span>Premier avis : <strong className="text-ink">{first ?? "–"}</strong></span>
            <span>Dernier AO : <strong className="text-ink">{latest && buyer.open_count > 0 ? latest : "–"}</strong></span>
            <span className="inline-flex items-center gap-1"><ViewsIcon className="h-3.5 w-3.5" /> <strong className="text-ink">{(buyer.total_views ?? 0) >= MIN_COUNT_DISPLAY ? buyer.total_views : "–"}</strong> vues</span>
            <span className="inline-flex items-center gap-1"><DownloadsIcon className="h-3.5 w-3.5" /> <strong className="text-ink">{(buyer.total_downloads ?? 0) >= MIN_COUNT_DISPLAY ? buyer.total_downloads : "–"}</strong> téléchargements</span>
          </p>
        </div>

        {(stats.sectors.length > 0 || stats.types.length > 0 || stats.regions.length > 0) && (
          <div className="border-t border-line px-4 py-3 sm:px-5">
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Ce qu'il achète</h2>
            <p className="mt-0.5 text-xs text-ink-soft">Clique un critère pour filtrer ses avis ci-dessous.</p>
            <div className="mt-2 space-y-2">
              {([
                { key: "sector" as const, icon: Tag, label: "Secteurs", items: stats.sectors },
                { key: "type" as const, icon: Briefcase, label: "Types de marché", items: stats.types },
                { key: "region" as const, icon: MapPin, label: "Régions", items: stats.regions },
              ]).map(
                ({ key, icon: Icon, label, items }) =>
                  items.length > 0 && (
                    <div key={key} className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ink-soft">
                        <Icon className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
                        {label}
                      </span>
                      {items.map((x) => (
                        <button
                          key={x.label}
                          type="button"
                          onClick={() => toggleStat(key, x.label)}
                          aria-pressed={filters[key] === x.label}
                          className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                            filters[key] === x.label ? "bg-lime text-ink" : "bg-[#f3f6ef] text-ink-soft hover:bg-[#e8eddf]"
                          }`}
                        >
                          {x.label} · {x.n}
                        </button>
                      ))}
                    </div>
                  )
              )}
            </div>
          </div>
        )}

        {relays.length > 0 && (
          <div className="border-t border-line px-4 py-3 sm:px-5">
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Ses avis sont publiés par</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {relays.map((r) => (
                <a key={r.slug} href={`/sources/${r.slug}`} className="inline-flex items-center gap-1.5 rounded-full bg-[#f3f6ef] py-1 pl-1 pr-3 text-sm font-bold text-ink hover:underline">
                  <SourceAvatar source={r} size={24} />
                  {r.name}
                  {r.verified === 1 && <VerifiedBadge />}
                </a>
              ))}
            </div>
          </div>
        )}

        {(emails.length > 0 || phones.length > 0) && (
          <div className="border-t border-line px-4 py-3 sm:px-5">
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Contacts</h2>
            <ul className="mt-2 space-y-3">
              {[...emails, ...phones].map((c) => (
                <li key={`${c.kind}-${c.value}`} className="flex items-start gap-3">
                  {c.kind === "email" ? <Mail className="mt-0.5 h-5 w-5 shrink-0 text-lime" aria-hidden="true" /> : <Phone className="mt-0.5 h-5 w-5 shrink-0 text-lime" aria-hidden="true" />}
                  <div className="min-w-0">
                    <a href={c.kind === "email" ? `mailto:${c.value}` : `tel:${c.value.replace(/\s/g, "")}`} className="break-all font-semibold text-ink hover:underline">
                      {c.value}
                    </a>
                    {c.tender_id && (
                      <p className="text-xs text-ink-soft">
                        {c.seen_count > 1 ? `Vu dans ${c.seen_count} de ses avis, ` : "Vu dans "}
                        <a href={`/ao/${encodeURIComponent(c.tender_id)}`} className="underline">{c.seen_count > 1 ? "le plus récent" : "un de ses avis"}</a>
                        {c.seen_at ? `, publié le ${formatDate(c.seen_at)}` : ""}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-ink-soft">
              {buyer.verified === 1 ? "Coordonnées vérifiées par AOMakity. " : "Coordonnées reprises des avis publiés par l'émetteur, pas encore vérifiées : contrôle-les avant de t'en servir. "}
              {withheld > 0 && `${withheld} adresse${withheld > 1 ? "s" : ""} individuelle${withheld > 1 ? "s" : ""} ne ${withheld > 1 ? "sont" : "est"} pas affichée${withheld > 1 ? "s" : ""} ici ; elles restent dans les avis d'origine.`}
            </p>
            <ReportBox slug={buyer.slug} />
          </div>
        )}
        {emails.length === 0 && phones.length === 0 && (
          <div className="border-t border-line px-4 py-2 sm:px-5">
            <ReportBox slug={buyer.slug} />
          </div>
        )}

        <div className="rounded-b-xl border-t border-line bg-[#f7f9f5] px-4 py-3 sm:px-5">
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
          <TenderItem
            key={tender.id}
            tender={tender}
            source={sourceById.get(tender.source)}
            alsoSources={alsoSourceProfiles(tender, sourceById)}
            showSimilar={false}
            onFollowChange={(s, isFollowing) => setSources((all) => all.map((x) => (x.slug === s ? { ...x, following: isFollowing } : x)))}
          />
        ))}
      </div>
      {!loading && !error && tenders.length === 0 && <p className="rounded-xl border border-line bg-white p-5 text-ink-soft">Aucun appel d'offres en cours pour ces critères.</p>}
      {loading && <Loading />}
      {error && <p role="alert" className="mt-4 text-sm text-red-700">Impossible de charger les appels d'offres.</p>}
      {tenders.length < total && !error && <div ref={moreRef} className="h-px" aria-hidden="true" />}
    </Shell>
  );
}
