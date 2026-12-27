import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Frame } from "../lib/embedded";
import ComingSoon from "../components/app/ComingSoon";
import { Building2, Calendar, CalendarClock, ExternalLink, Hourglass, Layers, Lock, LoaderCircle, Radar, Search, SlidersHorizontal, Tag, Target, Trophy } from "lucide-react";
import {
  AccessError,
  fetchAwards,
  fetchPlanned,
  fetchSources,
  recordPlannedEvent,
  rememberNext,
  toggleFollow,
  togglePlannedSave,
  MIN_COUNT_DISPLAY,
  type AwardItem,
  type AwardSectorCount,
  type AwardStats,
  type PlannedItem,
  type PlannedStats,
  type SourceProfile,
} from "../lib/api";
import { HERO_SECTION, HeroTiles } from "../components/app/HeroParts";
import Dropdown from "../components/app/Dropdown";
import { buildAwardsSentence, buildRadarSentence, cardTitle } from "../lib/greeting-cards";
import { SourceAvatar } from "../components/SourceBadge";
import VerifiedBadge from "../components/icons/VerifiedBadge";
import { DownloadButton, OpenButton, SaveButton, ShareButton, ViewsStat } from "../components/TenderActions";
import { SavesIcon, SharesIcon, ViewsIcon } from "../components/icons/InteractionIcons";
import ShareSheet from "../components/ShareSheet";
import Countdown from "../components/Countdown";
import { Summary, Tag2 } from "../components/TenderItem";
import { isRecent, shortDate, timeAgo } from "../lib/dates";

// Deux pages publiques tirées des avis qui ne sont pas des appels d'offres :
//   /resultats : qui a remporté quel marché (avis d'attribution) ;
//   /a-venir : ce que les émetteurs prévoient de lancer (plans de passation).
const SECTORS = [
  "BTP & Construction",
  "Fournitures & Équipements",
  "Services & Conseil",
  "Santé",
  "Éducation & Formation",
  "Agriculture & Environnement",
  "Énergie & Mines",
  "Transport & Logistique",
  "Télécoms & Numérique",
  "Finance & Banque",
  "Administration publique & Gouvernance",
  "ONG & Coopération internationale",
];

// Type de marché d'AOM Radar (09/10/2026, demande de Kevin : même ingéniosité que le menu Type d'AOM Projets) :
// mêmes 4 valeurs que le menu Type d'Appels d'offres (FilterBar.tsx) et que pp.procurement_type, bien réparties
// sur les données réelles (vérifié le 09/10/2026 : 79 Fournitures / 49 Travaux / 35 Consultance / 9 Services).
const PROCUREMENT_TYPES = ["Fournitures", "Travaux", "Services", "Consultance"];

function formatAmount(amount: number | null, currency: string | null): string | null {
  if (!amount) return null;
  return `${new Intl.NumberFormat("fr-FR").format(amount)} ${currency ?? "GNF"}`;
}

function Shell({ title, intro, children, hideHeading = false }: { title: string; intro: string; children: React.ReactNode; hideHeading?: boolean }) {
  const title_ = (
    <>
      {!hideHeading && (
        <>
          <h1 className="font-head text-3xl font-bold text-ink">{title}</h1>
          <p className="mt-1.5 text-ink-soft">{intro}</p>
        </>
      )}
      {children}
    </>
  );
  return (
    <Frame
      outerClass="min-h-screen bg-[#f7f9f5]"
      header={
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
            <a href="/" className="inline-flex min-h-11 shrink-0 items-center">
              <img src="/brand/logo-sombre.png" alt="AOMakity" width={150} height={30} className="h-7 w-auto" />
            </a>
            <a href="/app" className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
              Mon espace
            </a>
          </div>
        </header>
      }
      mainClass="mx-auto max-w-3xl px-5 pb-20 pt-8"
    >
      {title_}
    </Frame>
  );
}

function useInsights<T, S = AwardStats>(
  load: (page: number, q: string, sector: string, tile: string, sort: string) => Promise<{ items: T[]; total: number; stats?: S; sectors?: AwardSectorCount[] }>,
  defaultTile = "" // tuile active au premier chargement (08/10/2026, demande de Kevin : « 30 derniers jours » par défaut sur AOM Awards)
) {
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [tile, setTile] = useState(defaultTile); // tuile active de la carte d'en-tête (ex. « recent », « provisional »)
  const [sort, setSort] = useState(""); // "" = plus récents, "amount" = plus gros montants (08/10/2026)
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<S | undefined>(undefined);
  const [sectors, setSectors] = useState<AwardSectorCount[] | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [denied, setDenied] = useState<"login" | "plan" | null>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    const timer = setTimeout(() => {
      load(page, q, sector, tile, sort)
        .then((result) => {
          if (cancelled) return;
          setItems((previous) => (page === 1 ? result.items : [...previous, ...result.items]));
          setTotal(result.total);
          if (result.stats) setStats(result.stats);
          if (result.sectors) setSectors(result.sectors);
        })
        .catch((err) => {
          if (cancelled) return;
          if (err instanceof AccessError) setDenied(err.reason);
          else setError(true);
        })
        .finally(() => !cancelled && setLoading(false));
    }, q ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [page, q, sector, tile, sort, load]);

  const remaining = total - items.length;
  // Fil continu, comme les listes de sources, d'émetteurs et d'entreprises : la page suivante se charge en
  // approchant de la fin, sans bouton « Voir plus » (06/10/2026).
  useEffect(() => {
    const node = moreRef.current;
    if (!node || loading || error || remaining <= 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setPage((p) => p + 1);
      },
      { rootMargin: "800px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, error, remaining]);

  return {
    q,
    setQ: (v: string) => { setPage(1); setQ(v); },
    sector,
    setSector: (v: string) => { setPage(1); setSector(v); },
    tile,
    setTile: (v: string) => { setPage(1); setTile(v); },
    sort,
    setSort: (v: string) => { setPage(1); setSort(v); },
    items,
    total,
    stats,
    sectors,
    loading,
    error,
    denied,
    moreRef,
    // 09/10/2026, menu « Type » d'AOM Radar : filtre externe au hook (pas de setter dédié comme sector/tile/sort
    // ci-dessus), donc exposé pour que le composant appelant remette la page à 1 lui-même en le changeant.
    resetPage: () => setPage(1),
  };
}

function Filters({
  q,
  setQ,
  sector,
  setSector,
  placeholder,
  hideSearch = false,
  hideSector = false,
  sort,
  setSort,
}: {
  q: string;
  setQ: (v: string) => void;
  sector: string;
  setSector: (v: string) => void;
  placeholder: string;
  hideSearch?: boolean;
  hideSector?: boolean;
  sort?: string; // présent seulement sur AOM Awards (08/10/2026, demande de Kevin) : affiche le tri à côté de la recherche
  setSort?: (v: string) => void;
}) {
  if (hideSearch && hideSector && !setSort) return null;
  return (
    <div className="mt-6 flex flex-col gap-3 sm:flex-row">
      {!hideSearch && <label className="relative flex-1">
        <span className="sr-only">Rechercher</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={placeholder}
          className="h-11 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[15px] text-ink focus:outline-2 focus:outline-lime"
        />
      </label>}
      {!hideSector && (
        <div className="sm:w-56">
          <Dropdown label="Secteur" placeholder="Tous les secteurs" clearLabel="Tous les secteurs" value={sector} onChange={setSector} options={SECTORS.map((s) => ({ value: s, label: s }))} />
        </div>
      )}
      {setSort && (
        <div className="sm:w-56">
          <Dropdown
            label="Trier"
            placeholder="Plus récents"
            clearLabel="Plus récents"
            value={sort ?? ""}
            onChange={setSort}
            options={[{ value: "amount", label: "Plus gros montants" }]}
          />
        </div>
      )}
    </div>
  );
}

// Rangée de pastilles de secteur, dans la carte d'accueil d'AOM Awards (08/10/2026, demande de Kevin : « les
// boutons filtre secteur doivent être dans la carte », même mécanique que la rangée de sources de « Mes sources »).
function SectorPills({ sector, setSector, counts }: { sector: string; setSector: (v: string) => void; counts?: AwardSectorCount[] }) {
  // Chiffre entre parenthèses sur chaque pastille (08/10/2026, demande de Kevin) : évite de cliquer sur un secteur
  // vide sans le savoir à l'avance ; calculé sur q seul côté serveur (indépendant du secteur et de la tuile actifs).
  const byCount = new Map((counts ?? []).map((c) => [c.sector, c.n]));
  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrer par secteur">
      <button
        type="button"
        onClick={() => setSector("")}
        aria-pressed={sector === ""}
        className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold ${
          sector === "" ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink-soft hover:border-lime hover:text-ink"
        }`}
      >
        Tous les secteurs
      </button>
      {SECTORS.map((sec) => {
        const n = byCount.get(sec) ?? 0;
        return (
          <button
            key={sec}
            type="button"
            onClick={() => setSector(sector === sec ? "" : sec)}
            aria-pressed={sector === sec}
            className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-4 text-sm font-semibold ${
              sector === sec ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink-soft hover:border-lime hover:text-ink"
            }`}
          >
            {sec}
            {counts && <span className={sector === sec ? "text-ink-soft" : "text-ink-soft/70"}>({n})</span>}
          </button>
        );
      })}
    </div>
  );
}

function Footer({ shown, loading, error, moreRef }: { shown: number; loading: boolean; error: boolean; moreRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div className="mt-6 text-center">
      {error && <p role="alert" className="text-ink-soft">Impossible de charger la liste. Réessaie dans un instant.</p>}
      {!loading && !error && shown === 0 && <p className="text-ink-soft">Rien à afficher pour l'instant.</p>}
      {loading && <LoaderCircle className="mx-auto h-7 w-7 animate-spin text-lime" aria-label="Chargement" />}
      <div ref={moreRef} aria-hidden="true" />
    </div>
  );
}

const dateFmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null);

// Carte d'un marché attribué, même style que les cartes AO de l'onglet Appels d'offres (08/10/2026, demande de
// Kevin, inspirée de TenderItem.tsx) : en-tête source + « Suivre », titre, résumé dépliable (gagnant/montant, ou
// liste des lots pour un marché à plusieurs gagnants), repères (secteur, lots), ligne d'attribution avec pastille
// de statut (confirmée/provisoire) à la place de l'échéance, puis la barre de stats.
function AwardCard({ a, src, onFollowChange }: { a: AwardItem; src?: SourceProfile; onFollowChange?: (slug: string, following: boolean) => void }) {
  const navigate = useNavigate();
  const [saved, setSaved] = useState(a.saved ?? false);
  const [followBusy, setFollowBusy] = useState(false);
  const stats = a.stats;
  const date = shortDate(a.awarded_at ?? a.published_at);
  const single = a.lots.length === 1 ? a.lots[0] : null;
  const following = src?.following ?? false;

  async function handleFollow() {
    if (!src || followBusy) return;
    setFollowBusy(true);
    try {
      const result = await toggleFollow(src.slug);
      if (result === null) {
        rememberNext(window.location.pathname + window.location.search);
        navigate("/inscription");
        return;
      }
      onFollowChange?.(src.slug, result);
    } catch {
      // échec réseau : l'état ne change pas
    } finally {
      setFollowBusy(false);
    }
  }

  const lotsMore = !single ? (
    <div className="mt-3 space-y-3 rounded-lg bg-surface px-3.5 py-3">
      <h4 className="!font-sans text-[13px] font-bold uppercase tracking-wide text-ink-soft">{a.lots.length} lots attribués</h4>
      <ul className="space-y-1.5">
        {a.lots.map((lot) => {
          const lotAmount = formatAmount(lot.amount, lot.currency);
          return (
            <li key={lot.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
              <span className="min-w-0 break-words">
                {lot.lot_label && <span className="text-ink-soft">{lot.lot_label} · </span>}
                {lot.firm_slug ? (
                  <a href={`/entreprises/${lot.firm_slug}`} className="font-semibold text-ink hover:text-lime hover:underline">
                    {lot.winner}
                  </a>
                ) : (
                  <span className="font-semibold text-ink">{lot.winner}</span>
                )}
              </span>
              {lotAmount && <span className="text-ink-soft">{lotAmount}</span>}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-ink-soft/80">Tiré de l'avis d'attribution : vérifie les détails importants dans le document.</p>
    </div>
  ) : undefined;

  const winnerCount = single ? 1 : new Set(a.lots.map((l) => l.winner)).size;
  // Le nom du gagnant est affiché à part (ligne « Gagnant : », cliquable vers sa fiche) : le résumé ne répète donc
  // que le montant pour un marché à un seul gagnant (08/10/2026, demande de Kevin).
  const singleAmount = single ? formatAmount(single.amount, single.currency) : null;
  const summaryText = single
    ? singleAmount ? `Montant du marché : ${singleAmount}.` : ""
    : `${a.lots.length} lots attribués à ${winnerCount} entreprise${winnerCount > 1 ? "s" : ""}.`;

  return (
    <li className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(22,33,26,0.04)]">
      <div className="px-4 pt-3 sm:px-5">
        <div className="flex items-center gap-3">
          {src && (
            <a href={`/sources/${src.slug}`} aria-label={`Fiche de ${src.name}`} className="shrink-0">
              <SourceAvatar source={src} size={40} />
            </a>
          )}
          <div className="min-w-0 flex-1 leading-tight">
            {src && (
              <div className="flex items-center gap-1.5">
                <a href={`/sources/${src.slug}`} className="flex min-w-0 items-center gap-1 text-[15px] font-bold text-ink hover:underline">
                  <span className="truncate">{src.name}</span>
                  {src.verified === 1 && <VerifiedBadge />}
                </a>
                <span aria-hidden="true" className="text-ink-soft">·</span>
                <button
                  type="button"
                  onClick={handleFollow}
                  disabled={followBusy}
                  aria-pressed={following}
                  className={`shrink-0 cursor-pointer text-[15px] font-bold ${following ? "text-ink-soft hover:text-ink" : "text-lime hover:underline"}`}
                >
                  {following ? "Suivi" : "Suivre"}
                </button>
              </div>
            )}
            <span className="flex items-center gap-1.5 text-[13px] text-ink-soft">
              {timeAgo(a.published_at)}
              {isRecent(a.published_at) && <span className="ml-1 rounded-full bg-lime/15 px-2 py-0.5 text-xs font-bold text-lime-deep">Nouveau</span>}
            </span>
          </div>
        </div>

        <h3 className="mt-3 !font-sans text-[17px] font-bold leading-snug text-ink sm:text-[19px]">{a.object}</h3>
        {single && (
          <p className="mt-0.5 text-sm text-ink-soft">
            Gagnant :{" "}
            {single.firm_slug ? (
              <a href={`/entreprises/${single.firm_slug}`} className="font-semibold text-ink hover:text-lime hover:underline">
                {single.winner}
              </a>
            ) : (
              <span className="font-semibold text-ink">{single.winner}</span>
            )}
          </p>
        )}
        {a.buyer && (
          <p className="mt-0.5 text-sm text-ink-soft">
            Émetteur :{" "}
            {a.buyer_slug ? (
              <a href={`/acheteurs/${a.buyer_slug}`} className="font-semibold hover:text-lime hover:underline">
                {a.buyer}
              </a>
            ) : (
              <span className="font-semibold">{a.buyer}</span>
            )}
          </p>
        )}
        {a.tender_id && (
          <a href={`/ao/${a.tender_id}`} className="mt-0.5 inline-block text-xs font-semibold text-lime hover:underline">
            Voir l'appel d'offres d'origine →
          </a>
        )}

        {(summaryText || lotsMore) && <Summary text={summaryText} more={lotsMore} />}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {a.sector && <Tag2 icon={Building2}>{a.sector}</Tag2>}
          {a.lots.length > 1 && <Tag2 icon={Layers}>{`${a.lots.length} lots`}</Tag2>}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-soft">
            <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{date ? `Attribué le : ${date}` : "Date d'attribution inconnue"}</span>
          </p>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${
              a.provisional ? "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300" : "bg-lime/15 text-lime-deep"
            }`}
          >
            {a.provisional ? <Hourglass className="h-3.5 w-3.5" aria-hidden="true" /> : <Trophy className="h-3.5 w-3.5" aria-hidden="true" />}
            {a.provisional ? "Provisoire" : "Confirmée"}
          </span>
        </div>
      </div>

      <div className="mx-4 mt-3 flex border-t border-line py-1 sm:mx-5">
        <ViewsStat count={stats.views} />
        <SaveButton tenderId={a.notice_id} saved={saved} onChange={setSaved} bar count={stats.saves} />
        {(a.pdf_url || a.image_count > 0) && <DownloadButton tenderId={a.notice_id} count={stats.downloads} images={!a.pdf_url} />}
        <ShareButton tenderId={a.notice_id} title={a.object} bar count={stats.shares} />
        {a.source_url && <OpenButton tenderId={a.notice_id} url={a.source_url} count={stats.opens ?? 0} />}
      </div>
    </li>
  );
}

function Locked({ reason }: { reason: "login" | "plan" }) {
  return (
    <div className="mt-8 rounded-xl border border-line bg-white p-6 text-center">
      <Lock className="mx-auto h-8 w-8 text-lime" aria-hidden="true" />
      <p className="mt-3 font-head text-xl font-bold text-ink">Réservé au forfait Nimba</p>
      <p className="mt-1.5 text-ink-soft">
        Découvre qui remporte les marchés, chez quels émetteurs et à quels prix, pour mieux préparer tes propres offres.
      </p>
      <a
        href={reason === "login" ? "/inscription" : "/abonnement"}
        className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-lime px-5 text-sm font-bold text-darker hover:opacity-90"
      >
        {reason === "login" ? "Se connecter" : "Passer au forfait Nimba"}
      </a>
    </div>
  );
}

export function ResultatsPage({ query, firstName = null }: { query?: string; firstName?: string | null }) {
  const s = useInsights<AwardItem>(fetchAwards, "recent");
  const setQ = s.setQ;
  useEffect(() => {
    if (query !== undefined) setQ(query.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  // Quelle source a publié l'attribution (08/10/2026, demande de Kevin, inspiré des cartes AO de l'onglet
  // Appels d'offres) : chargées une fois, affichées en en-tête de chaque carte comme sur TenderItem.
  const [sources, setSources] = useState<SourceProfile[] | null>(null);
  useEffect(() => {
    fetchSources().then(setSources).catch(() => undefined);
  }, []);
  const sourceById = useMemo(() => new Map((sources ?? []).map((src) => [src.id, src])), [sources]);
  // Toutes les cartes de la même source se mettent à jour ensemble (comme sur le fil « Appels d'offres »).
  const handleFollowChange = useCallback((slug: string, following: boolean) => {
    setSources((prev) => prev?.map((src) => (src.slug === slug ? { ...src, following } : src)) ?? prev);
  }, []);
  // AOM Awards vierge (24/12/2026) : aucune attribution publique et aucune recherche en cours → page d'attente.
  if (!s.loading && !s.error && !s.denied && s.total === 0 && !s.q) {
    return (
      <Shell title="AOM Awards" intro="Les résultats des marchés publiés sur AOMakity.">
        <ComingSoon
          Icon={Trophy}
          title="Les résultats des marchés arrivent"
          text="Bientôt, les émetteurs publieront ici les résultats de leurs appels d'offres lancés sur AOMakity : qui a remporté quel marché, et pour quel montant."
          points={["Résultats publiés directement par l'émetteur", "Le gagnant relié à sa page entreprise", "Une alerte quand un marché de ton secteur est attribué"]}
        />
      </Shell>
    );
  }
  if (s.denied) {
    return (
      <Shell title="AOM Awards" intro="Qui a remporté quel marché : les attributions publiées par les organismes, pour connaître les émetteurs, les concurrents et les prix pratiqués.">
        <Locked reason={s.denied} />
      </Shell>
    );
  }
  // Salutation et phrase écrites d'avance (lib/greeting-cards.ts), comme « Appels d'offres », « Mes sources » et
  // « Favoris » (07/10/2026, demande de Kevin). Les tuiles sont de vrais filtres, pas une simple information.
  const hour = new Date().getHours();
  const title = cardTitle(firstName, hour);
  const sentence = buildAwardsSentence({ firstName, hour, total: s.total, last30: s.stats?.last30 ?? 0, provisional: s.stats?.provisional ?? 0 });
  return (
    <Shell title="AOM Awards" intro="Qui a remporté quel marché : les attributions publiées par les organismes, pour connaître les émetteurs, les concurrents et les prix pratiqués." hideHeading>
      <div className={HERO_SECTION}>
        <div className="px-4 pb-3 pt-4 sm:px-5">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft">
            <Trophy className="h-4 w-4 text-lime" aria-hidden="true" /> AOM Awards
          </p>
          <h1 className="mt-1 font-head text-[28px] font-bold leading-tight text-ink">{title}</h1>
          <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">{sentence}</p>
        </div>
        <div className="px-4 pb-4 sm:px-5">
          <HeroTiles
            tiles={[
              // « 30 derniers jours » en première position (08/10/2026, demande de Kevin) : inclut déjà les
              // marchés définitifs ET provisoires de la période (le filtre ne distingue pas provisional).
              { key: "recent", icon: CalendarClock, value: s.stats?.last30, label: "30 derniers jours", short: "30 jours", active: s.tile === "recent", urgent: false, onClick: () => s.setTile(s.tile === "recent" ? "" : "recent") },
              // value = s.stats?.total (sur q/secteur seul), pas s.total (pagination.total, qui suit la tuile
              // active) : sinon cette tuile affichait le même chiffre que « 30 derniers jours » une fois sur elle.
              { key: "total", icon: Trophy, value: s.stats?.total, label: "marchés attribués", short: "marchés", active: s.tile === "", urgent: false, onClick: () => s.setTile("") },
              { key: "provisional", icon: Hourglass, value: s.stats?.provisional, label: "provisoires", short: "provisoires", active: s.tile === "provisional", urgent: false, onClick: () => s.setTile(s.tile === "provisional" ? "" : "provisional") },
            ]}
          />
        </div>
        <div className="px-4 pb-4 sm:px-5">
          <SectorPills sector={s.sector} setSector={s.setSector} counts={s.sectors} />
        </div>
      </div>
      <Filters q={s.q} setQ={s.setQ} sector={s.sector} setSector={s.setSector} placeholder="Entreprise, émetteur ou objet du marché" hideSearch={query !== undefined} hideSector />
      <ul className="mt-5 space-y-3">
        {s.items.map((a) => (
          <AwardCard key={a.notice_id} a={a} src={sourceById.get(a.source)} onFollowChange={handleFollowChange} />
        ))}
      </ul>
      <Footer shown={s.items.length} loading={s.loading} error={s.error} moreRef={s.moreRef} />
    </Shell>
  );
}

export function AVenirPage({
  query,
  firstName = null,
  prefSectors = [],
  prefProcurementTypes = [],
}: { query?: string; firstName?: string | null; prefSectors?: string[]; prefProcurementTypes?: string[] } = {}) {
  const [includePast, setIncludePast] = useState(false);
  // key : changer le réglage relance la liste depuis la première page.
  return (
    <AVenirList
      key={includePast ? "all" : "upcoming"}
      includePast={includePast}
      setIncludePast={setIncludePast}
      query={query}
      firstName={firstName}
      prefSectors={prefSectors}
      prefProcurementTypes={prefProcurementTypes}
    />
  );
}

// Barre de stats d'un marché prévu (08/10/2026, demande de Kevin : « impose la même structure et le même design
// qu'une carte AO ») — même design que TenderActions.tsx, mais branchée sur /tenders/planned/:id/…, un marché
// prévu n'est pas un tenders.id. Pas de bouton PDF (aucun document individuel disponible).
const PLANNED_BAR_BUTTON =
  "inline-flex min-h-[3.75rem] min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[12px] font-semibold text-ink-soft hover:bg-surface sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm";

function PlannedCountLabel({ count, plural }: { count: number; plural: string }) {
  return <span className="max-w-full truncate tabular-nums">{count >= MIN_COUNT_DISPLAY ? count : plural}</span>;
}

function PlannedViewsStat({ count }: { count: number }) {
  return (
    <span
      className="inline-flex min-h-[3.75rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[12px] font-semibold text-ink-soft/80 sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm"
      title={`${count} vue${count > 1 ? "s" : ""}`}
    >
      <ViewsIcon className="h-5 w-5 shrink-0" />
      <PlannedCountLabel count={count} plural="Vues" />
    </span>
  );
}

function PlannedSaveButton({ id, saved, onChange, count }: { id: number; saved: boolean; onChange: (saved: boolean) => void; count: number }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await togglePlannedSave(id);
      if (result === null) {
        rememberNext(window.location.pathname + window.location.search);
        navigate("/inscription");
        return;
      }
      onChange(result);
    } catch {
      // échec réseau : l'état ne change pas
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={handleClick} aria-pressed={saved} className={`${PLANNED_BAR_BUTTON} ${saved ? "text-lime" : "text-ink-soft"}`}>
      <SavesIcon className="h-5 w-5 shrink-0" />
      <PlannedCountLabel count={count} plural="Favoris" />
    </button>
  );
}

function PlannedShareButton({ id, url, title, count }: { id: number; url: string; title: string; count: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={PLANNED_BAR_BUTTON}>
        <SharesIcon className="h-5 w-5 shrink-0" />
        <PlannedCountLabel count={count} plural="Partages" />
      </button>
      <ShareSheet open={open} onClose={() => setOpen(false)} url={url} title={title} onShared={() => recordPlannedEvent(id, "share")} />
    </>
  );
}

// Pas de fiche AOMakity dédiée à un marché prévu : « Clics » renvoie vers la page Telemo/ARMP d'origine, seulement
// quand on l'a (23 lignes sur 221 le 08/10/2026 : ce n'est pas un lien précis vers la ligne, juste la liste des plans).
function PlannedOpenButton({ id, url, count }: { id: number; url: string; count: number }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={() => recordPlannedEvent(id, "open")} className={PLANNED_BAR_BUTTON}>
      <ExternalLink className="h-5 w-5 shrink-0" aria-hidden="true" />
      <PlannedCountLabel count={count} plural="Clics" />
    </a>
  );
}

// Une vue = la carte reste visible (au moins la moitié) pendant 1,5 s, comme sur les cartes AO et AOM Projets.
const seenPlanned = new Set<number>();
function usePlannedViewOnce(id: number) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || seenPlanned.has(id) || typeof IntersectionObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          timer = setTimeout(() => {
            if (seenPlanned.has(id)) return;
            seenPlanned.add(id);
            recordPlannedEvent(id, "view");
            observer.disconnect();
          }, 1500);
        } else if (timer) {
          clearTimeout(timer);
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [id]);
  return ref;
}

// Carte d'un marché prévu, même structure et même style qu'une carte AO (08/10/2026, demande de Kevin) : en-tête
// source (avatar, nom, Suivre, « il y a X »), titre, « Lancé par », repères (méthode/échéances/montant/référence à
// la place du résumé IA, qui n'existe pas pour un plan de passation), pastilles secteur/type, dépôt prévu + compte
// à rebours, puis la barre de stats. Pas d'« AO similaires » (pas de calcul fait pour les plans).
function PlannedCard({
  p,
  source,
  onFollowChange,
}: {
  p: PlannedItem;
  source?: SourceProfile;
  onFollowChange?: (slug: string, following: boolean) => void;
}) {
  const navigate = useNavigate();
  const [saved, setSaved] = useState(p.saved ?? false);
  const [followBusy, setFollowBusy] = useState(false);
  const following = source?.following ?? false;
  const ref = usePlannedViewOnce(p.id);
  const stats = p.stats;
  const amount = formatAmount(p.estimated_amount, "GNF");

  async function handleFollow() {
    if (!source || followBusy) return;
    setFollowBusy(true);
    try {
      const result = await toggleFollow(source.slug);
      if (result === null) {
        rememberNext(window.location.pathname + window.location.search);
        navigate("/inscription");
        return;
      }
      onFollowChange?.(source.slug, result);
    } catch {
      // échec réseau : l'état ne change pas
    } finally {
      setFollowBusy(false);
    }
  }

  const details = [
    p.method && `Méthode : ${p.method}`,
    p.planned_period && !p.deadline_at && `Période prévue : ${p.planned_period}`,
    p.award_at && `Attribution prévue : ${dateFmt(p.award_at)}`,
    p.start_at && `Début prévu : ${dateFmt(p.start_at)}`,
    amount && `Montant estimé : ${amount}`,
    p.reference && `Réf. ${p.reference}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article ref={ref} className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(22,33,26,0.04)]">
      <div className="px-4 pt-3 sm:px-5">
        <div className="flex items-center gap-3">
          {source && (
            <a href={`/sources/${source.slug}`} aria-label={`Fiche de ${source.name}`} className="shrink-0">
              <SourceAvatar source={source} size={40} />
            </a>
          )}
          <div className="min-w-0 flex-1 leading-tight">
            {source && (
              <div className="flex items-center gap-1.5">
                <a href={`/sources/${source.slug}`} className="flex min-w-0 items-center gap-1 text-[15px] font-bold text-ink hover:underline">
                  <span className="truncate">{source.name}</span>
                  {source.verified === 1 && <VerifiedBadge />}
                </a>
                <span aria-hidden="true" className="text-ink-soft">·</span>
                <button
                  type="button"
                  onClick={handleFollow}
                  disabled={followBusy}
                  aria-pressed={following}
                  className={`shrink-0 cursor-pointer text-[15px] font-bold ${following ? "text-ink-soft hover:text-ink" : "text-lime hover:underline"}`}
                >
                  {following ? "Suivi" : "Suivre"}
                </button>
              </div>
            )}
            {p.created_at && <span className="flex items-center gap-1.5 text-[13px] text-ink-soft">{timeAgo(p.created_at)}</span>}
          </div>
        </div>

        <h3 className="mt-3 !font-sans text-[17px] font-bold leading-snug text-ink sm:text-[19px]">{p.object}</h3>
        {p.buyer && (
          <p className="mt-0.5 text-sm text-ink-soft">
            Lancé par :{" "}
            {p.buyer_slug ? (
              <a href={`/acheteurs/${p.buyer_slug}`} className="font-semibold hover:text-lime hover:underline">
                {p.buyer}
              </a>
            ) : (
              <span className="font-semibold">{p.buyer}</span>
            )}
          </p>
        )}

        {details && <p className="mt-2 text-sm text-ink-soft">{details}</p>}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {p.sector && <Tag2 icon={Building2}>{p.sector}</Tag2>}
          {p.procurement_type && <Tag2 icon={Tag}>{p.procurement_type}</Tag2>}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-soft">
            <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{p.deadline_at ? `Dépôt prévu : ${shortDate(p.deadline_at)}` : "Sans date de dépôt connue"}</span>
          </p>
          <Countdown deadline={p.deadline_at} />
        </div>
      </div>

      <div className="mx-4 mt-3 flex border-t border-line py-1 sm:mx-5">
        <PlannedViewsStat count={stats.views} />
        <PlannedSaveButton id={p.id} saved={saved} onChange={setSaved} count={stats.saves} />
        {p.source_url && (
          <>
            <PlannedShareButton id={p.id} url={p.source_url} title={p.object} count={stats.shares} />
            <PlannedOpenButton id={p.id} url={p.source_url} count={stats.opens} />
          </>
        )}
      </div>
    </article>
  );
}

function AVenirList({
  includePast,
  setIncludePast,
  query,
  firstName = null,
  prefSectors = [],
  prefProcurementTypes = [],
}: {
  includePast: boolean;
  setIncludePast: (v: boolean) => void;
  query?: string;
  firstName?: string | null;
  prefSectors?: string[];
  prefProcurementTypes?: string[];
}) {
  // Type de marché (09/10/2026, menu « Type », même ingéniosité qu'AOM Projets) : état local, comme includePast
  // n'a pas besoin de l'être (pas de remontage forcé, ce n'est qu'un filtre de plus).
  const [type, setType] = useState("");
  // Sur mobile, Secteur et Type se replient derrière un bouton « Filtres » (09/10/2026, même mécanique que
  // FilterBar.tsx/AOM Projets).
  const [filtersOpen, setFiltersOpen] = useState(false);
  const load = useCallback(
    // 5e paramètre « tile » du hook partagé (useInsights) non utilisé ici : Radar n'a plus de filtre par tuile
    // depuis le retrait de dated/nodate (09/10/2026, décision de Kevin de ne plus afficher les marchés sans date).
    (page: number, q: string, sector: string, _tile: string, sort: string) => {
      const hasProfile = prefSectors.length > 0 || prefProcurementTypes.length > 0;
      // Profil : classe en premier ce qui correspond au secteur/type suivi, comme le fil Appels d'offres
      // (08/10/2026, demande de Kevin) — seulement sans recherche texte et sans tri explicite choisi dans le menu
      // « Trier » (09/10/2026). prefSectors/prefProcurementTypes sont envoyés dès qu'un profil existe, pas
      // seulement en relevance : ils servent aussi au séparateur de la liste.
      const autoRelevance = !q.trim() && hasProfile && sort === "";
      return fetchPlanned(page, q, sector, includePast, type, {
        sort: autoRelevance ? "relevance" : sort === "" ? undefined : (sort as "relevance" | "deadline" | "recent" | "popular"),
        prefSectors: hasProfile ? prefSectors : undefined,
        prefProcurementTypes: hasProfile ? prefProcurementTypes : undefined,
      });
    },
    [includePast, type, prefSectors, prefProcurementTypes]
  );
  const s = useInsights<PlannedItem, PlannedStats>(load);
  const setQ = s.setQ;
  useEffect(() => {
    if (query !== undefined) setQ(query.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  // Source qui a publié chaque plan (08/10/2026, même principe que les cartes AO/AOM Awards) : chargées une fois,
  // affichées en en-tête de chaque carte.
  const [sources, setSources] = useState<SourceProfile[] | null>(null);
  useEffect(() => {
    fetchSources().then(setSources).catch(() => undefined);
  }, []);
  const sourceById = useMemo(() => new Map((sources ?? []).map((src) => [src.id, src])), [sources]);
  const handleFollowChange = useCallback((slug: string, following: boolean) => {
    setSources((prev) => prev?.map((src) => (src.slug === slug ? { ...src, following } : src)) ?? prev);
  }, []);
  // Salutation et phrase écrites d'avance (lib/greeting-cards.ts), comme les autres onglets AOM (08/10/2026,
  // demande de Kevin : « réfère-toi du style des autres cartes »). Les tuiles sont de vrais filtres.
  const hour = new Date().getHours();
  const title = cardTitle(firstName, hour);
  const sentence = buildRadarSentence({ firstName, hour, total: s.stats?.total ?? s.total });

  // Séparateur « Tu as vu tout ce qui correspond à ton profil » (08/10/2026, demande de Kevin), même condition que
  // l'envoi de sort=relevance dans load() ci-dessus (09/10/2026 : + sort === "", un tri explicite dans le menu
  // « Trier » prime sur le profil).
  const fromProfileSort = !s.q.trim() && (prefSectors.length > 0 || prefProcurementTypes.length > 0) && s.sort === "";
  const hasProfile = prefSectors.length > 0 || prefProcurementTypes.length > 0;
  const inProfile = (p: PlannedItem) =>
    (prefSectors.length === 0 || (!!p.sector && prefSectors.includes(p.sector))) &&
    (prefProcurementTypes.length === 0 || (!!p.procurement_type && prefProcurementTypes.includes(p.procurement_type)));
  const firstOutsideProfile = fromProfileSort ? s.items.findIndex((p) => !inProfile(p)) : -1;

  return (
    <Shell title="AOM Radar" intro="Les marchés que les organismes guinéens prévoient de lancer, d'après leurs plans de passation officiels. Ce ne sont pas encore des appels d'offres : les dates sont prévisionnelles. Repère-les à l'avance pour te préparer." hideHeading>
      <div className={HERO_SECTION}>
        <div className="px-4 pb-3 pt-4 sm:px-5">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft">
            <Radar className="h-4 w-4 text-lime" aria-hidden="true" /> AOM Radar
          </p>
          <h1 className="mt-1 font-head text-[28px] font-bold leading-tight text-ink">{title}</h1>
          <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">{sentence}</p>
        </div>
        <div className="px-4 pb-4 sm:px-5">
          <HeroTiles
            tiles={[
              // « Pour toi » (09/10/2026, demande de Kevin, même tuile que le fil Appels d'offres/AOM Projets) :
              // affiche le nombre de marchés prévus dont le secteur ET le type correspondent au profil
              // (personnel/Entreprise), et ramène au tri Pertinence (la liste met d'abord ces marchés, puis le
              // séparateur, puis les autres — déjà géré plus bas par fromProfileSort/firstOutsideProfile).
              { key: "pourToi", icon: Target, value: s.stats?.profileMatch, label: "pour toi", short: "pour toi", active: s.sort === "", urgent: false, onClick: () => s.setSort("") },
              // Total (09/10/2026, demande de Kevin : une seule tuile pleine largeur « ne plaît pas »), non
              // cliquable (info: true) comme sur AOM Projets — « avec date de dépôt »/« sans date encore fixée »
              // retirées le même jour ne sont pas réintroduites (les marchés sans date ne sont plus affichés du
              // tout, plus rien à distinguer).
              { key: "total", icon: Radar, value: s.stats?.total, label: "marchés prévus", short: "prévus", active: false, urgent: false, onClick: () => {}, info: true },
            ]}
          />
        </div>
        {/* Secteur/Type/Trier (09/10/2026, même ingéniosité qu'AOM Projets, à la place des pastilles de secteur) :
            Secteur liste tous les secteurs vers lesquels des marchés prévus sont destinés (s.sectors), Type reprend
            les 4 valeurs d'Appels d'offres. Sur mobile, Secteur/Type se replient derrière un bouton « Filtres »,
            partagent la même ligne une fois ouverts ; Trier reste toujours visible, intact, à droite — même ordre
            (order-1/2/3) que FilterBar.tsx. */}
        <div className="px-4 pb-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              className="order-1 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-ink sm:hidden"
            >
              <SlidersHorizontal className="h-4 w-4 text-lime" aria-hidden="true" />
              Filtres{[s.sector, type].filter(Boolean).length > 0 && ` (${[s.sector, type].filter(Boolean).length})`}
            </button>

            <div className="order-2 ml-auto flex items-center gap-1 sm:order-2 sm:ml-0">
              <span className="text-sm font-semibold text-ink-soft">Trier</span>
              <Dropdown
                label="Trier par"
                placeholder={hasProfile ? "Pertinence" : "Fin proche"}
                variant="plain"
                align="right"
                value={s.sort}
                onChange={(v) => s.setSort(v)}
                options={[
                  ...(hasProfile ? [{ value: "relevance", label: "Pertinence" }] : []),
                  { value: "deadline", label: "Fin proche" },
                  { value: "recent", label: "Récents" },
                  { value: "popular", label: "Populaires" },
                ]}
              />
            </div>

            <div className={`${filtersOpen ? "" : "hidden sm:block"} order-3 min-w-0 basis-full sm:order-1 sm:flex-1 sm:basis-auto`}>
              <div className={`${filtersOpen ? "grid" : "hidden"} grid-cols-2 gap-2 sm:flex`}>
                <div className="min-w-0 sm:max-w-[14rem]">
                  <Dropdown
                    label="Secteur"
                    placeholder="Secteur"
                    clearLabel="Tous"
                    value={s.sector}
                    onChange={s.setSector}
                    options={(s.sectors ?? []).map((sec) => ({ value: sec.sector, label: `${sec.sector} (${sec.n})` }))}
                  />
                </div>
                <div className="min-w-0 sm:max-w-[14rem]">
                  <Dropdown
                    label="Type"
                    placeholder="Type"
                    clearLabel="Tous"
                    value={type}
                    onChange={(v) => { s.resetPage(); setType(v); }}
                    options={PROCUREMENT_TYPES.map((t) => ({ value: t, label: t }))}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
        {/* 09/10/2026, demande de Kevin : déplacé dans la carte d'accueil, à côté des autres filtres (Secteur/Type/
            Trier), au lieu de rester en dehors sur fond blanc — reste historique d'avant la refonte de la rangée de
            filtres, jamais migré avec elle. 08/10/2026, demande de Kevin après avoir repéré un plan dont le dépôt
            « prévu aujourd'hui » ne correspondait à aucun AO réel publié : un AO réel sort toujours plusieurs
            semaines avant sa date limite de dépôt, donc une prévision à moins de 30 jours sans AO déjà vu est quasi
            sûrement une date de plan jamais mise à jour, pas un marché réellement imminent. Les marchés sans
            aucune date de dépôt connue ne sont plus affichés du tout (décision de Kevin), d'où la mention
            explicite ci-dessous. */}
        <div className="px-4 pb-4 sm:px-5">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
            <input type="checkbox" checked={includePast} onChange={(event) => setIncludePast(event.target.checked)} className="h-4 w-4 accent-[#7CB342]" />
            Afficher aussi les marchés dont la date prévue est dépassée ou trop proche pour être fiable
          </label>
          <p className="mt-1 text-xs text-ink-soft">
            Seuls les marchés avec une date de dépôt connue sont affichés. Ceux prévus à moins de 30 jours ne le sont pas par défaut : ce sont presque toujours des prévisions anciennes jamais mises à jour.
          </p>
        </div>
      </div>
      <Filters q={s.q} setQ={s.setQ} sector={s.sector} setSector={s.setSector} placeholder="Objet du marché ou organisme" hideSearch={query !== undefined} hideSector />
      <div className="mt-5 space-y-3">
        {s.items.map((p, index) => (
          <Fragment key={p.id}>
            {index === firstOutsideProfile && index > 0 && (
              <div className="rounded-xl border border-dashed border-line bg-white px-4 py-3 text-center" role="separator">
                <p className="text-sm font-bold text-ink">Tu as vu tout ce qui correspond à ton profil</p>
                <p className="mt-0.5 text-[13px] text-ink-soft">Voici les autres marchés prévus, hors de tes secteurs ou types suivis.</p>
              </div>
            )}
            <PlannedCard p={p} source={sourceById.get(p.source_id ?? "")} onFollowChange={handleFollowChange} />
          </Fragment>
        ))}
      </div>
      <Footer shown={s.items.length} loading={s.loading} error={s.error} moreRef={s.moreRef} />
    </Shell>
  );
}
