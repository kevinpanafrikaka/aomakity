import { useCallback, useEffect, useMemo, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import NotificationsPanel from "../components/app/NotificationsPanel";
import EntreprisePage from "../pages/EntreprisePage";
import SoldePage from "../pages/SoldePage";
import { COMPANY_SAVED, fetchInbox, fetchMyProfile, fetchOrganisation, fetchSources, fetchWallet, type MyProfile, type SourceProfile } from "../lib/api";
import { EmbeddedProvider } from "../lib/embedded";
import { syncPush } from "../lib/push";
import { fetchIssuerLists, fetchIssuerOrg, fetchIssuerTenders, type IssuerLists, type IssuerOrg, type IssuerTender } from "../lib/issuer";
import HomePage from "./HomePage";
import VerifyGate from "./VerifyGate";
import IssuerLayout, { type IssuerSection } from "./IssuerLayout";
import PublicationPage from "./PublicationPage";
import PublicationsPage from "./PublicationsPage";
import PublishPage from "./PublishPage";
import { IssuerSpaceContext, type IssuerSpace } from "./context";
import { Empty } from "./ui";

// Espace émetteur (28/12/2026, maquette validée par Kevin) : /app/emetteur/*. Architecture propre, sans fil ni AOM World.
const TITLES: Record<string, { section: IssuerSection; title: string }> = {
  publications: { section: "publications", title: "Suivi des AO" },
  publier: { section: "accueil", title: "Publier un AO" },
  solde: { section: "solde", title: "Solde" },
  organisation: { section: "organisation", title: "Organisation" },
  notifications: { section: "notifications", title: "Notifications" },
};
const HOME = { section: "accueil" as const, title: "Créer un AO" };

interface Loaded {
  me: MyProfile;
  org: IssuerOrg | null;
  verified: boolean;
  lists: IssuerLists;
  tenders: IssuerTender[];
}

export default function IssuerApp() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const notif = new URLSearchParams(search).get("notif"); // clic sur une notification de l'appareil
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [unread, setUnread] = useState(0);
  const [sources, setSources] = useState<SourceProfile[]>([]);
  const [query, setQuery] = useState("");

  const reloadBalance = useCallback(() => {
    fetchWallet()
      .then((wallet) => setBalance(wallet.balance))
      .catch(() => undefined);
  }, []);

  const reloadTenders = useCallback(async () => {
    const tenders = await fetchIssuerTenders();
    setData((current) => current && { ...current, tenders });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await fetchMyProfile();
        if (cancelled) return;
        if (!me) return navigate("/inscription", { replace: true });
        if (!me.profileCompleted || !me.companyReady) return navigate("/profil", { replace: true });
        const [org, organisation, lists, tenders] = await Promise.all([fetchIssuerOrg(), fetchOrganisation(), fetchIssuerLists(), fetchIssuerTenders()]);
        if (!cancelled) setData({ me, org, verified: organisation.verification.verified, lists, tenders });
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    reloadBalance();
    fetchInbox()
      .then((inbox) => !cancelled && setUnread(inbox.unread))
      .catch(() => undefined);
    fetchSources()
      .then((list) => !cancelled && setSources(list))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [navigate, reloadBalance]);

  // Vérification obtenue ou retirée (page Organisation) : le badge du menu suit sans recharger.
  useEffect(() => {
    const refresh = () =>
      void fetchOrganisation()
        .then(({ verification }) => setData((current) => current && { ...current, verified: verification.verified }))
        .catch(() => undefined);
    window.addEventListener(COMPANY_SAVED, refresh);
    return () => window.removeEventListener(COMPANY_SAVED, refresh);
  }, []);

  // Notification de l'appareil touchée alors que l'application est déjà ouverte (message de sw.js).
  useEffect(() => {
    void syncPush();
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const message = event.data as { type?: string; url?: string } | null;
      if (message?.type === "open" && typeof message.url === "string" && message.url.startsWith("/")) navigate(message.url);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [navigate]);

  // Changement de page : retour en haut, sauf vers une ancre (vérification de l'entreprise).
  useEffect(() => {
    if (!window.location.hash) window.scrollTo({ top: 0 });
  }, [pathname]);

  const sourceById = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources]);

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface p-6">
        {error ? (
          <Empty title="Impossible de charger ton espace" text="Vérifie ta connexion.">
            <button type="button" onClick={() => window.location.reload()} className="cursor-pointer text-[15px] font-bold text-lime-deep underline">
              Réessayer
            </button>
          </Empty>
        ) : (
          <LoaderCircle className="h-7 w-7 animate-spin text-lime" role="status" aria-label="Chargement" />
        )}
      </div>
    );
  }

  const { section, title } = TITLES[pathname.split("/")[3] ?? ""] ?? HOME;
  const space: IssuerSpace = {
    ...data,
    setOrg: (org) => setData((current) => current && { ...current, org }),
    reloadTenders,
    balance,
    reloadBalance,
    query,
  };

  return (
    <IssuerSpaceContext.Provider value={space}>
      <IssuerLayout me={data.me} section={section} title={title} unread={unread} balance={balance} verified={data.verified} hideAlert={!data.verified && /^\/app\/emetteur(\/publier)?\/?$/.test(pathname)} query={query} onQuery={setQuery}>
        {data.org && (data.org.status === "suspended" || data.org.status === "rejected") && section !== "solde" && section !== "organisation" && section !== "notifications" ? (
          <Empty title="Publication suspendue" text={data.org.reviewNote ?? "Écris à contact@aomakity.com pour en savoir plus."} />
        ) : (
          <EmbeddedProvider>
            <Routes>
              <Route index element={data.verified ? <HomePage /> : <VerifyGate />} />
              <Route path="publications" element={<PublicationsPage />} />
              <Route path="publications/:id" element={<PublicationPage />} />
              {/* Une seule route : la couper en deux viderait le formulaire au premier enregistrement. Un brouillon existant reste ouvrable. */}
              <Route path="publier/:id?" element={data.verified || /\/publier\/./.test(pathname) ? <PublishPage /> : <VerifyGate />} />
              <Route path="solde" element={<div className="mx-auto max-w-3xl"><SoldePage issuer onPlanChange={reloadBalance} /></div>} />
              <Route path="organisation" element={<div className="mx-auto max-w-4xl"><EntreprisePage issuer /></div>} />
              <Route
                path="notifications"
                element={
                  <div className="mx-auto max-w-3xl">
                    <NotificationsPanel
                      plan={data.me.plan}
                      query={query}
                      sourceById={sourceById}
                      sourceNews={0}
                      onOpenSources={() => navigate("/app?vue=offres")}
                      onBack={() => navigate("/app/emetteur")}
                      onUnread={setUnread}
                      openId={notif}
                      onOpened={() => navigate("/app/emetteur/notifications", { replace: true })}
                      issuer
                    />
                  </div>
                }
              />
              <Route path="*" element={<Navigate to="/app/emetteur" replace />} />
            </Routes>
          </EmbeddedProvider>
        )}
      </IssuerLayout>
    </IssuerSpaceContext.Provider>
  );
}
