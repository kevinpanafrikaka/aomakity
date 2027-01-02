import { CardIcon } from "../components/icons/CardIcon";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { syncPush } from "../lib/push";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { EmbeddedProvider } from "../lib/embedded";
import { SourcesListPage, SourceDetailPage } from "./SourcesPage";
import CandidaturePage from "./CandidaturePage";
import { BuyerDetailPage, BuyersListPage } from "./AcheteursPage";
import { ResultatsPage, AVenirPage } from "./MarchesPage";
import { MondePage } from "./MondePage";
import ProjetsPage from "./ProjetsPage";
import AomGiftBanner from "../components/app/AomGiftBanner";
import WorldHeader from "../components/app/WorldHeader";
import AlertesPage from "./AlertesPage";
import SoldePage from "./SoldePage";
import EntreprisePage from "./EntreprisePage";
import VerifierPage from "./VerifierPage";
import { LoaderCircle, Sparkles, X } from "lucide-react";
import AppLayout, { sectionOf, type Tab } from "../components/app/AppLayout";
import FilterBar, { NO_FILTERS, type FeedFilters } from "../components/app/FilterBar";
import BidderPanel from "../components/app/BidderPanel";
import NotificationsPanel from "../components/app/NotificationsPanel";
import { ActiveFilters, HERO_SECTION, HeroTiles, feedFilterChips } from "../components/app/HeroParts";
import { MySourcesHero, SuggestSources, type SourceTile } from "../components/app/MySourcesHero";
import { MyTendersHero } from "../components/app/MyFavoritesHero";
import { ApplicationCards, ApplicationsEmpty, viewApplications, type AppTile, type MyView } from "../components/app/MyApplications";
import { fetchMyApplications, type MyApplicationSummary } from "../lib/candidature";
import { NO_FAV_FILTERS, isClosed, isSoon, viewFavorites, type FavFilters, type FavTile } from "../lib/favorites";
import SaveSuggestions from "../components/app/SaveSuggestions";
import TodayLine from "../components/app/TodayLine";
import TenderItem from "../components/TenderItem";
import { buildGreeting } from "../lib/greeting";
import { daysUntil } from "../lib/dates";
import {
  fetchFavorites,
  fetchFollowedSlugs,
  fetchInbox,
  markSourcesSeen,
  COMPANY_SAVED,
  fetchMyProfile,
  fetchSources,
  fetchTenders,
  downloadTendersExcel,
  logoutUser,
  type MyProfile,
  type SourceProfile,
  type TenderCard,
  alsoSourceProfiles,
} from "../lib/api";
import { iconOf } from "../components/icons/CardIcon";

const YouIcon = iconOf("cible");
const SoonIcon = iconOf("limite");
const NewIcon = iconOf("resume");

// Accueil connecté, inspiré de Facebook (docs/accueil-facebook.md) : rangée de sources, onglets, filtres, fil en
// défilement continu. « Pour toi » = filtres du profil ; une recherche ou un filtre manuel prend le dessus.

const PAGE_SIZE = 10;

const TABS: Array<[Tab, string]> = [
  ["pour-toi", "Appels d'offres"],
  ["mes-sources", "Mes sources"],
  ["enregistres", "AO suivis"],
];

function ToIssuer({ page }: { page: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`/app/emetteur/${page}${search}${hash}`} replace />;
}

export default function AppPage() {
  const navigate = useNavigate();
  const { pathname, search: locationSearch } = useLocation();
  const [sharedTender, setSharedTender] = useState<TenderCard | null | undefined>(undefined); // AO ouvert par un lien partagé (/ao/:id) ; null = introuvable
  const [openNotif, setOpenNotif] = useState<string | null>(null); // notification à ouvrir (clic sur une notification de l'appareil)
  const section = sectionOf(pathname);
  // Arrivée simple sur /app (connexion), sans lien d'AO partagé ni de notification : lu une fois, avant que l'adresse change.
  const plainEntry = useRef(/^\/app\/?$/.test(pathname) && !locationSearch);
  const [me, setMe] = useState<MyProfile | null>(null);
  const [unread, setUnread] = useState(0);
  // Favoris : filtres et tuile appliqués ici (la liste entière est chargée), favoris retirés pendant la visite (annulation possible).
  const [favFilters, setFavFilters] = useState<FavFilters>(NO_FAV_FILTERS);
  const [favTile, setFavTile] = useState<FavTile>(null);
  const [favRemoved, setFavRemoved] = useState<Set<string>>(new Set());
  // « AO suivis » : candidatures (null = en chargement) et partie choisie ; sans choix, Candidatures s'il y en a, sinon Enregistrés.
  const [applications, setApplications] = useState<MyApplicationSummary[] | null>(null);
  const [applicationsError, setApplicationsError] = useState(false);
  const [myView, setMyView] = useState<MyView | null>(null);
  const [appTile, setAppTile] = useState<AppTile>(null);
  const [onlyNew, setOnlyNew] = useState(false); // « Mes sources » : seulement les AO nouveaux depuis la dernière visite
  const [srcCounts, setSrcCounts] = useState<{ news: number; soon: number; today: number } | null>(null);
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
  const [exporting, setExporting] = useState<"idle" | "busy" | "error">("idle");
  const sentinelRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const [counts, setCounts] = useState<{ forYou: number; soon: number; today: number; nearestDays: number | null } | null>(null);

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
        else if (!profile.profileCompleted || !profile.companyReady) navigate("/profil", { replace: true });
        else {
          setMe(profile);
          // Un émetteur arrive dans son espace, pas sur le fil des soumissionnaires (27/12/2026) ; le menu y mène ensuite.
          if (profile.space === "emetteur" && plainEntry.current) navigate("/app/emetteur", { replace: true });
          const notif = new URLSearchParams(window.location.search).get("notif");
          if (profile.space === "emetteur" && notif) navigate(`/app/emetteur/notifications?notif=${encodeURIComponent(notif)}`, { replace: true });
          plainEntry.current = false; // une seule fois : cet effet rejoue quand l'adresse change
        }
      })
      .catch(() => {
        if (!cancelled) setError("Impossible de charger ton espace. Vérifie ta connexion et réessaie.");
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [section]);

  // Forfait prolongé depuis « Mon solde » : relire le profil pour que le forfait affiché suive.
  const reloadMe = useCallback(() => {
    fetchMyProfile()
      .then((profile) => {
        if (profile) setMe(profile);
      })
      .catch(() => undefined);
  }, []);

  // Page Organisation enregistrée (logo, secteurs recherchés…) : le menu, le fil et la carte d'accueil suivent.
  useEffect(() => {
    window.addEventListener(COMPANY_SAVED, reloadMe);
    return () => window.removeEventListener(COMPANY_SAVED, reloadMe);
  }, [reloadMe]);

  // Lien d'un AO partagé : /app?ao=<id> ouvre le fil « Appels d'offres » avec la carte de cet AO en tête.
  useEffect(() => {
    const id = new URLSearchParams(locationSearch).get("ao");
    if (!id) return;
    setTab("pour-toi");
    setSearch("");
    setSharedTender(undefined);
    navigate("/app", { replace: true });
    fetchTenders(1, 1, undefined, undefined, { ids: [id], includeClosed: true })
      .then((r) => setSharedTender(r.tenders[0] ?? null))
      .catch(() => setSharedTender(null));
  }, [locationSearch, navigate]);

  // Clic sur une notification de l'appareil : /app?notif=<id> ouvre la page Notifications sur cette notification.
  useEffect(() => {
    const id = new URLSearchParams(locationSearch).get("notif");
    if (!id) return;
    setOpenNotif(id);
    setTab("notifications");
    navigate("/app", { replace: true });
  }, [locationSearch, navigate]);

  // Application déjà ouverte : le service worker lui demande d'aller à l'adresse de la notification (sans recharger).
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | null;
      if (data?.type === "open" && typeof data.url === "string" && data.url.startsWith("/")) navigate(data.url);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [navigate]);

  // Pastille de la cloche : notifications non lues dès l'ouverture de la page.
  useEffect(() => {
    if (!me) return;
    void syncPush(); // rattache cet appareil au compte connecté s'il est déjà abonné aux notifications
    fetchInbox().then((data) => setUnread(data.unread)).catch(() => undefined);
  }, [me]);

  // Chiffres de la carte du haut. Forfait gratuit : tous les AO, car son fil ne suit pas le profil (01/01/2027). Sinon : AO du profil, dont ceux qui se terminent dans la semaine et ceux publiés aujourd'hui.
  useEffect(() => {
    if (!me) return;
    const profile = me.plan === "free" ? undefined : { sectors: me.sectors, regions: me.regions, marketTypes: me.marketTypes };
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
        })
      )
      .catch(() => undefined);
  }, [me]);

  // Sources suivies : la clé change quand on en suit ou en quitte une, ce qui recharge « Mes sources ».
  const followedSources = sources.filter((source) => source.following);
  const followedKey = followedSources.map((source) => source.slug).join(",");

  // Tuiles de « Mes sources » : nouveaux, à échéance dans la semaine, publiés aujourd'hui (uniquement les sources suivies).
  useEffect(() => {
    if (!me || tab !== "mes-sources" || section || followedKey === "") {
      setSrcCounts(null);
      return;
    }
    const slugs = followedKey.split(",");
    Promise.all([
      fetchTenders(1, 1, undefined, slugs, { newOnly: true }),
      fetchTenders(1, 1, undefined, slugs, { deadlineWithin: 7 }),
      fetchTenders(1, 1, undefined, slugs, { publishedWithin: 0 }),
    ])
      .then(([news, soon, today]) => setSrcCounts({ news: news.total, soon: soon.total, today: today.total }))
      .catch(() => undefined);
  }, [me, tab, section, followedKey]);

  const loadApplications = useCallback(() => {
    setApplicationsError(false);
    fetchMyApplications()
      .then(setApplications)
      .catch(() => setApplicationsError(true));
  }, []);
  useEffect(() => {
    if (me && tab === "enregistres" && !section) loadApplications();
  }, [me, tab, section, loadApplications]);

  const loadSeq = useRef(0);

  const load = useCallback(
    async (nextPage: number, replace: boolean) => {
      if (!me || tab === "notifications" || section) return;
      // Seule la requête la plus récente met l'écran à jour (changement d'onglet ou de filtre pendant un chargement).
      const seq = ++loadSeq.current;
      setLoading(true);
      setError(null);
      try {
        if (tab === "enregistres") {
          const saved = (await fetchFavorites()) ?? [];
          if (seq !== loadSeq.current) return;
          setFavRemoved(new Set());
          setTenders(saved);
          setTotal(saved.length);
          setPage(1);
          return;
        }

        // Profil : ne filtre plus, il classe en premier ce qui correspond (les autres suivent) ; seuls les filtres manuels restreignent.
        // Compte gratuit (01/01/2027, décision de Kevin) : pas de classement selon le profil, les plus récents d'abord.
        const fromProfile = tab === "pour-toi" && !query && me.plan !== "free";
        const criteria = {
          sectors: filters.sector ? [filters.sector] : [],
          regions: filters.region ? [filters.region] : [],
          marketTypes: filters.type ? [filters.type] : [],
        };
        const extra = {
          q: query || undefined,
          // Recommandés : classement par pertinence dans « Pour toi » (hors recherche), récents ailleurs.
          sort: filters.sort === "auto" ? (fromProfile ? ("relevance" as const) : ("recent" as const)) : filters.sort,
          deadlineWithin: filters.deadline === "7" || filters.deadline === "30" ? Number(filters.deadline) : undefined,
          publishedWithin: filters.published === "today" ? 0 : undefined,
          includeClosed: filters.deadline === "closed",
          prefer: fromProfile ? { sectors: me.sectors, regions: me.regions, marketTypes: me.marketTypes } : undefined,
        };

        let slugs: string[] | undefined = sourceFilter ? [sourceFilter] : undefined;
        if (tab === "mes-sources") {
          const followed = await fetchFollowedSlugs();
          if (seq !== loadSeq.current) return;
          if (followed.length === 0) {
            setTenders([]);
            setTotal(0);
            setPage(1);
            return;
          }
          slugs = sourceFilter ? [sourceFilter] : followed;
        }

        // « Mes sources » : les AO nouveaux d'abord (séparateur « Déjà vus » dans le fil), ou seulement eux via la tuile.
        const feedExtra = tab === "mes-sources" ? { ...extra, newOnly: onlyNew, newFirst: !onlyNew && filters.sort === "auto" } : extra;
        const result = await fetchTenders(nextPage, PAGE_SIZE, criteria, slugs, feedExtra);
        if (seq !== loadSeq.current) return;
        setTenders((current) => (replace ? result.tenders : [...current, ...result.tenders]));
        setTotal(result.total);
        setPage(nextPage);
      } catch {
        if (seq === loadSeq.current) setError("Impossible de charger les appels d'offres. Réessaie dans un instant.");
      } finally {
        if (seq === loadSeq.current) setLoading(false);
      }
    },
    [me, tab, query, filters, sourceFilter, section, onlyNew, followedKey]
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

  // « Mes sources » : les nouveautés restent marquées tant qu'on est sur l'onglet (séparateur « Déjà vus », pastilles) ; elles sont
  // comptées comme vues en quittant l'onglet (ou en fermant la page), puis la pastille de la cloche repart à zéro.
  const seenRef = useRef<string[]>([]);
  seenRef.current = followedSources.filter((source) => (source.new_count ?? 0) > 0).map((source) => source.slug);
  useEffect(() => {
    if (tab !== "mes-sources" || section) return;
    const flush = () => {
      if (seenRef.current.length > 0) markSourcesSeen(seenRef.current);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      const slugs = seenRef.current;
      if (slugs.length === 0) return;
      markSourcesSeen(slugs);
      setSources((all) => all.map((source) => (source.following ? { ...source, new_count: 0 } : source)));
    };
  }, [tab, section]);

  // Clic sur une tuile : applique son filtre ; un second clic sur une tuile déjà active le retire (sauf « pour toi », qui
  // est l'état normal). Si les filtres et le fil sont loin sous l'écran (mobile), on y amène doucement : les filtres, « Tout effacer » et les premiers résultats restent visibles.
  function selectTile(key: string, active: boolean, apply: FeedFilters) {
    setFilters(active && key !== "you" ? NO_FILTERS : apply);
    const feed = feedRef.current;
    if (feed && feed.getBoundingClientRect().top > window.innerHeight * 0.55) {
      feed.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  async function handleLogout() {
    await logoutUser().catch(() => undefined);
    navigate("/", { replace: true });
  }

  const greeting = buildGreeting({
    firstName: me?.firstName ?? null,
    hour: new Date().getHours(),
    forYou: counts?.forYou ?? 0,
    soon: counts?.soon ?? 0,
    nearestDays: counts?.nearestDays ?? null,
    allTenders: me?.plan === "free",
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

  // Séparateur du fil « Appels d'offres » : premier AO hors profil, seulement si le fil est classé par pertinence et qu'il y a
  // du profil renseigné ET au moins un AO du profil avant (même règle que le tri côté serveur).
  const hasProfile = me.sectors.length + me.regions.length + me.marketTypes.length > 0;
  const inProfile = (t: (typeof tenders)[number]) =>
    (me.sectors.length === 0 || (!!t.sector && me.sectors.includes(t.sector))) &&
    (me.regions.length === 0 || (!!t.region && (t.region === "National" || me.regions.includes(t.region)))) &&
    (me.marketTypes.length === 0 || (!!t.procurement_type && me.marketTypes.includes(t.procurement_type)));
  const separate = tab === "pour-toi" && !query && me.plan !== "free" && hasProfile && filters.sort === "auto";
  const firstOutside = separate ? tenders.findIndex((t) => !inProfile(t)) : -1;
  // « Mes sources » : les AO nouveaux d'abord, puis le séparateur « Déjà vus » au premier AO déjà consulté.
  const firstSeen = tab === "mes-sources" && !query && !onlyNew && filters.sort === "auto" ? tenders.findIndex((t) => !t.is_new) : -1;

  const sourceNews = sources.reduce((sum, source) => sum + (source.new_count ?? 0), 0);

  // Favoris : ce qui reste enregistré (les cartes retirées restent affichées pour pouvoir annuler) ; la recherche du haut filtre la liste.
  const favSaved = tab === "enregistres" ? tenders.filter((t) => !favRemoved.has(t.id)) : [];
  const favUpcoming = favSaved.filter((t) => !isClosed(t)).map((t) => daysUntil(t.deadline_at)).filter((d): d is number => d !== null && d >= 0);
  const favStats = {
    total: favSaved.length,
    soon: favSaved.filter(isSoon).length,
    closed: favSaved.filter(isClosed).length,
    nearestDays: favUpcoming.length > 0 ? Math.min(...favUpcoming) : null,
  };
  const favView = tab === "enregistres" ? viewFavorites(tenders, favFilters, favTile, query) : { list: tenders, firstClosed: -1 };
  const favOptions = {
    sectors: [...new Set(favSaved.map((t) => t.sector).filter((v): v is string => !!v))].sort(),
    regions: [...new Set(favSaved.map((t) => t.region).filter((v): v is string => !!v))].sort(),
    types: [...new Set(favSaved.map((t) => t.procurement_type).filter((v): v is string => !!v))].sort(),
  };
  // Tant que les candidatures chargent, on attend avant de choisir la partie, pour ne pas changer d'écran sous les yeux.
  const currentView: MyView = myView ?? (applicationsError || applications?.length === 0 ? "enregistres" : "candidatures");
  const inApplications = tab === "enregistres" && currentView === "candidatures";
  const inSaved = tab === "enregistres" && !inApplications;
  const shownApplications = viewApplications(applications ?? [], appTile, query);
  const shownTenders = inApplications ? [] : tab === "enregistres" ? favView.list : tenders;

  const heading = query
    ? `Résultats pour « ${query} »`
    : tab === "pour-toi"
      ? me.firstName ? `Bonjour ${me.firstName}` : "Bonjour"
      : TABS.find(([value]) => value === tab)?.[1];
  const subtitle = query
    ? "Recherche dans tous les appels d'offres actifs."
    : tab === "pour-toi"
      ? me.plan === "free" ? "Tous les appels d'offres actifs, les plus récents d'abord." : "Tous les appels d'offres actifs, ceux de ton profil en premier."
      : tab === "mes-sources"
        ? "Les appels d'offres des sources que tu suis."
        : "Les appels d'offres que tu as enregistrés.";

  return (
    <AppLayout
      me={me}
      tab={tab}
      onTab={(value) => {
        if (section === "monde" || section === "resultats" || section === "radar" || section === "projets" || tab === "notifications") setSearch("");
        if (section) navigate("/app");
        setTab(value);
        setSourceFilter(null);
        setOnlyNew(false);
        setFavTile(null);
        setAppTile(null);
        setMyView(null);
      }}
      search={search}
      onSearch={(value) => {
        if (section && section !== "monde" && section !== "resultats" && section !== "radar" && section !== "projets") navigate("/app");
        setSearch(value);
      }}
      onLogout={handleLogout}
      alertBadge={unread + sourceNews}
      right={<BidderPanel plan={me.plan} hideTasks={tab === "enregistres" && !section} refreshKey={`${pathname}:${tab}`} />}
    >
      {section ? (
        <EmbeddedProvider>
          <Routes>
            <Route
              path="monde/*"
              element={
                <MondePage
                  query={search}
                  firstName={me?.firstName ?? null}
                  onMySources={() => {
                    navigate("/app");
                    setTab("mes-sources");
                    setSourceFilter(null);
                    setOnlyNew(false);
                  }}
                />
              }
            />
            <Route path="sources" element={<SourcesListPage />} />
            <Route path="sources/:slug" element={<SourceDetailPage />} />
            <Route path="acheteurs" element={<BuyersListPage />} />
            <Route path="acheteurs/:slug" element={<BuyerDetailPage />} />
            <Route path="projets" element={<ProjetsPage query={search} firstName={me?.firstName ?? null} prefSectors={me?.sectors ?? []} />} />
            <Route path="resultats" element={<ResultatsPage query={search} firstName={me?.firstName ?? null} />} />
            <Route
              path="radar"
              element={<AVenirPage query={search} firstName={me?.firstName ?? null} prefSectors={me?.sectors ?? []} prefProcurementTypes={me?.marketTypes ?? []} />}
            />
            <Route path="alertes" element={<AlertesPage onBack={() => { setTab("notifications"); navigate("/app"); }} />} />
            {/* Un émetteur retrouve son solde et son organisation dans son propre espace (28/12/2026). */}
            <Route path="solde" element={me.space === "emetteur" ? <ToIssuer page="solde" /> : <SoldePage onPlanChange={reloadMe} />} />
            <Route path="compte" element={<Navigate to="/app/solde" replace />} />
            <Route path="organisation" element={me.space === "emetteur" ? <ToIssuer page="organisation" /> : <EntreprisePage />} />
            <Route path="organisation/verifier" element={<VerifierPage />} />
            {/* Équipes masquées le 25/12/2026 (« un abonnement = un compte ») : EquipePage reste dans le code. */}
            <Route path="equipe" element={<Navigate to="/app/solde" replace />} />
            {/* « Mon profil » est réuni avec Organisation (02/01/2027). */}
            <Route path="profil" element={<Navigate to="/app/organisation" replace />} />
            {/* Dépôt d'une candidature à un AO publié sur AOMakity (28/12/2026). */}
            <Route path="candidature/:id" element={<CandidaturePage />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        </EmbeddedProvider>
      ) : tab === "notifications" ? (
        <NotificationsPanel
          plan={me.plan}
          query={search}
          sourceById={sourceById}
          sourceNews={sourceNews}
          onOpenSources={() => setTab("mes-sources")}
          onBack={() => setTab("pour-toi")}
          onUnread={setUnread}
          openId={openNotif}
          onOpened={() => setOpenNotif(null)}
        />
      ) : (
        <>
      {tab === "mes-sources" && <WorldHeader active="mes-sources" compact onMySources={() => undefined} />}
      {tab === "pour-toi" && <AomGiftBanner />}
      {me.plan === "free" && bannerOpen && (
        <div className="relative mb-4 overflow-hidden rounded-xl bg-darker p-4 pr-12 text-white xl:hidden">
          <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-lime/20 blur-2xl" aria-hidden="true" />
          <p className="relative flex items-center gap-2 font-head text-base font-bold">
            <Sparkles className="h-5 w-5 text-lime" aria-hidden="true" />
            Tes alertes sont désactivées
          </p>
          <p className="relative mt-1 text-sm text-white/75">Passe à Nakry ou Nimba pour voir en premier les appels d'offres qui te correspondent, et en être prévenu chaque jour.</p>
          <a href="/abonnement?plan=entreprise" className="relative mt-3 inline-flex min-h-11 items-center rounded-lg bg-lime px-4 text-sm font-bold text-darker hover:opacity-90">
            Voir les forfaits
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


      {tab !== "enregistres" && !(tab === "pour-toi" && !query) && !(tab === "mes-sources" && !query) && (
        <div className="mt-3">
          <FilterBar filters={filters} onChange={setFilters} noRelevance={me.plan === "free"} />
        </div>
      )}

      {tab === "enregistres" ? (
        <MyTendersHero
          view={currentView}
          onView={(value) => { setMyView(value); setAppTile(null); setFavTile(null); }}
          applications={applications}
          appTile={appTile}
          onAppTile={setAppTile}
          firstName={me?.firstName ?? null}
          region={me?.companyRegion ?? null}
          stats={favStats}
          tile={favTile}
          onTile={setFavTile}
          filters={favFilters}
          onFilters={setFavFilters}
          options={favOptions}
          shown={favView.list.length}
          query={query}
          onClearQuery={() => setSearch("")}
          onClear={() => {
            setFavFilters(NO_FAV_FILTERS);
            setFavTile(null);
            setSearch("");
          }}
        />
      ) : tab === "mes-sources" && !query ? (
        <MySourcesHero
          firstName={me?.firstName ?? null}
          followed={followedSources}
          activeSlug={sourceFilter}
          onPick={setSourceFilter}
          counts={srcCounts}
          activeTile={onlyNew ? "news" : filters.deadline === "7" && filters.sort === "deadline" ? "soon" : filters.published === "today" ? "today" : null}
          onTile={(tile: SourceTile) => {
            if (tile === "news") {
              setOnlyNew((value) => !value);
              return;
            }
            const active = tile === "soon" ? filters.deadline === "7" && filters.sort === "deadline" : filters.published === "today";
            selectTile(tile, active, tile === "soon" ? { ...NO_FILTERS, deadline: "7", sort: "deadline" } : { ...NO_FILTERS, published: "today" });
          }}
          filters={filters}
          onFilters={setFilters}
          onClear={() => {
            setFilters(NO_FILTERS);
            setOnlyNew(false);
            setSourceFilter(null);
          }}
          total={total}
          loading={loading}
          feedRef={feedRef}
        />
      ) : tab === "pour-toi" && !query ? (
        <section className={HERO_SECTION}>
          <div className="px-4 pb-3 pt-4 sm:px-5">
            <TodayLine region={me.companyRegion} />
            <h1 className="mt-1 font-head text-[28px] font-bold leading-tight text-ink">{greeting.title}</h1>
            <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">
              {counts ? greeting.sentence : "Chargement de ton résumé…"}
            </p>
          </div>

          <div className="px-4 pb-4 sm:px-5">
            <HeroTiles
              tiles={[
                {
                  key: "you",
                  icon: YouIcon,
                  value: counts?.forYou,
                  label: me.plan === "free" ? (counts?.forYou === 1 ? "appel d'offres en cours" : "appels d'offres en cours") : "pour toi",
                  short: me.plan === "free" ? "en cours" : "pour toi",
                  active: JSON.stringify(filters) === JSON.stringify(NO_FILTERS),
                  urgent: false,
                  onClick: () => selectTile("you", JSON.stringify(filters) === JSON.stringify(NO_FILTERS), NO_FILTERS),
                },
                {
                  key: "soon",
                  icon: SoonIcon,
                  value: counts?.soon,
                  label: counts?.soon === 1 ? "se termine dans 7 jours" : "se terminent dans 7 jours",
                  short: "7 jours",
                  active: filters.deadline === "7" && filters.sort === "deadline",
                  urgent: !!counts && counts.soon > 0 && counts.nearestDays !== null && counts.nearestDays <= 3,
                  onClick: () => selectTile("soon", filters.deadline === "7" && filters.sort === "deadline", { ...NO_FILTERS, deadline: "7", sort: "deadline" }),
                },
                {
                  key: "today",
                  icon: NewIcon,
                  value: counts?.today,
                  label: counts?.today === 1 ? "nouveau aujourd'hui" : "nouveaux aujourd'hui",
                  short: counts?.today === 1 ? "nouveau" : "nouveaux",
                  active: filters.published === "today",
                  urgent: false,
                  onClick: () => selectTile("today", filters.published === "today", { ...NO_FILTERS, published: "today" }),
                },
              ]}
            />

            <div ref={feedRef} className="mt-2 scroll-mt-16 border-t border-line pt-3">
              <FilterBar
                filters={filters}
                onChange={setFilters}
                noRelevance={me.plan === "free"}
                action={
                  // Fichier Excel : Nakry et Nimba seulement, avec les filtres et la recherche en cours.
                  me.plan !== "free" && (
                    <button
                      type="button"
                      disabled={exporting === "busy"}
                      title="Télécharger cette liste dans un fichier Excel"
                      onClick={() => {
                        setExporting("busy");
                        downloadTendersExcel({
                          q: query,
                          sector: filters.sector,
                          region: filters.region,
                          type: filters.type,
                          deadlineWithin: filters.deadline === "7" || filters.deadline === "30" ? Number(filters.deadline) : undefined,
                          publishedWithin: filters.published === "today" ? 0 : undefined,
                          includeClosed: filters.deadline === "closed",
                          recentFirst: filters.sort === "recent",
                        })
                          .then(() => setExporting("idle"))
                          .catch(() => setExporting("error"));
                      }}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[13px] font-semibold text-ink-soft hover:border-lime disabled:cursor-wait disabled:opacity-60"
                    >
                      {exporting === "busy" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CardIcon name="tableau" className="h-5 w-5" />}
                      Excel
                    </button>
                  )
                }
              />
            </div>
            <ActiveFilters
              chips={feedFilterChips(filters, setFilters)}
              onClear={() => setFilters(NO_FILTERS)}
              summary={loading && tenders.length === 0 ? "Chargement…" : `${total} ${total > 1 ? "appels d'offres affichés" : "appel d'offres affiché"}`}
            />
            {exporting === "error" && <p role="alert" className="mt-2 text-right text-xs text-red-700">Le fichier Excel n'a pas pu être créé. Réessaie.</p>}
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

      {tab === "pour-toi" && !query && sharedTender !== undefined && (
        <div className="mt-3">
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <p className="text-sm font-bold text-lime-deep">L'appel d'offres que tu as ouvert</p>
            <button type="button" onClick={() => setSharedTender(undefined)} className="cursor-pointer text-sm font-semibold text-ink-soft hover:text-ink">
              Masquer
            </button>
          </div>
          {sharedTender ? (
            <TenderItem tender={sharedTender} source={sourceById.get(sharedTender.source)} alsoSources={alsoSourceProfiles(sharedTender, sourceById)} />
          ) : (
            <p className="rounded-xl border border-dashed border-line bg-white p-4 text-sm text-ink-soft">Cet appel d'offres n'est plus disponible, ou le lien est incomplet.</p>
          )}
        </div>
      )}

      {inApplications && applications && applications.length === 0 && <ApplicationsEmpty free={me.plan === "free"} onBrowse={() => { setTab("pour-toi"); setSourceFilter(null); }} />}
      {inApplications && shownApplications.length > 0 && <ApplicationCards applications={shownApplications} />}
      {inApplications && applications && applications.length > 0 && shownApplications.length === 0 && (
        <p className="mt-3 rounded-xl border border-dashed border-line bg-white p-6 text-center text-sm text-ink-soft">Aucune candidature ne correspond à ces critères.</p>
      )}
      {inApplications && !applications && (applicationsError ? (
        <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950 dark:text-red-300">
          Impossible de charger tes candidatures.{" "}
          <button type="button" onClick={loadApplications} className="cursor-pointer font-semibold underline">Réessayer</button>
        </p>
      ) : (
        <div className="flex justify-center py-10"><LoaderCircle className="h-6 w-6 animate-spin text-lime" aria-label="Chargement" /></div>
      ))}

      <div className="mt-3 space-y-4">
        {shownTenders.map((tender, index) => (
          <Fragment key={tender.id}>
            {index === favView.firstClosed && inSaved && (
              <div className="rounded-xl border border-dashed border-line bg-white px-4 py-3 text-center" role="separator">
                <p className="text-sm font-bold text-ink">Clôturés</p>
                <p className="mt-0.5 text-[13px] text-ink-soft">Les favoris dont la date limite est passée, ou dont l'avis est clos.</p>
              </div>
            )}
            {index === firstSeen && index > 0 && (
              <div className="rounded-xl border border-dashed border-line bg-white px-4 py-3 text-center" role="separator">
                <p className="text-sm font-bold text-ink">Déjà vus</p>
                <p className="mt-0.5 text-[13px] text-ink-soft">Les appels d'offres de tes sources arrivés avant ta dernière visite.</p>
              </div>
            )}
            {index === firstOutside && (
              <div className="rounded-xl border border-dashed border-line bg-white px-4 py-3 text-center" role="separator">
                <p className="text-sm font-bold text-ink">Tu as vu tout ce qui correspond à ton profil</p>
                <p className="mt-0.5 text-[13px] text-ink-soft">Voici les autres appels d'offres actifs, hors de tes secteurs, régions ou types.</p>
              </div>
            )}
            <TenderItem
              tender={tender}
              source={sourceById.get(tender.source)}
              alsoSources={alsoSourceProfiles(tender, sourceById)}
              onFollowChange={(slug, following) => setSources((all) => all.map((s) => (s.slug === slug ? { ...s, following } : s)))}
              onSaveChange={
                tab === "enregistres"
                  ? (id, saved) => setFavRemoved((all) => { const next = new Set(all); if (saved) next.delete(id); else next.add(id); return next; })
                  : undefined
              }
            />
          </Fragment>
        ))}
      </div>

      {!loading && !error && inSaved && favSaved.length > 0 && favView.list.length === 0 && (
        <p className="mt-3 rounded-xl border border-dashed border-line bg-white p-6 text-center text-sm text-ink-soft">Aucun favori ne correspond à ces critères.</p>
      )}
      {/* Aucun favori : des appels d'offres à enregistrer d'un clic ; un enregistrement rejoint la liste tout de suite. */}
      {!loading && !error && inSaved && favSaved.length === 0 && (
        <SaveSuggestions
          prefer={me.plan === "free" ? null : { sectors: me.sectors, regions: me.regions, marketTypes: me.marketTypes }}
          savedIds={new Set(tenders.map((t) => t.id))}
          onSaved={(tender) => setTenders((all) => [...all, { ...tender, saved: true, saved_at: new Date().toISOString() }])}
          onBrowse={() => { setTab("pour-toi"); setSourceFilter(null); }}
        />
      )}

      {!loading && !error && tenders.length === 0 && tab === "mes-sources" && !query && followedSources.length === 0 && sources.length > 0 && (
        <SuggestSources
          sources={sources}
          onFollowed={(slug) => setSources((all) => all.map((s) => (s.slug === slug ? { ...s, following: true } : s)))}
        />
      )}

      {!loading && !error && tenders.length === 0 && tab !== "enregistres" && !(tab === "mes-sources" && !query && followedSources.length === 0) && (
        <div className="mt-4 rounded-xl border border-dashed border-line bg-white p-8 text-center">
          <p className="font-head text-lg font-bold text-ink">Rien pour le moment</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-soft">
            {query && "Aucun appel d'offres ne correspond à cette recherche."}
            {!query && tab === "mes-sources" && (onlyNew ? "Rien de nouveau depuis ta dernière visite." : "Aucun appel d'offres actif ne correspond à ces critères dans tes sources.")}
            {!query && tab === "pour-toi" && "Aucun appel d'offres actif ne correspond à ces critères. Nous en collectons chaque jour."}
          </p>
          {tab === "mes-sources" && (
            <a href="/sources" className="mt-4 inline-flex min-h-11 items-center px-4 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime">
              Choisir des sources à suivre
            </a>
          )}
          {tab === "pour-toi" && !query && JSON.stringify(filters) !== JSON.stringify(NO_FILTERS) && (
            <button
              type="button"
              onClick={() => setFilters(NO_FILTERS)}
              className="mt-4 min-h-11 cursor-pointer rounded px-4 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime"
            >
              Retirer les filtres
            </button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950 dark:text-red-300">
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
        </>
      )}
    </AppLayout>
  );
}
