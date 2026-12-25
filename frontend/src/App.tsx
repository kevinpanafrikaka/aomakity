import { BrowserRouter, Navigate, Routes, Route, useParams } from "react-router-dom";
import ComingSoonPublicPage from "./pages/ComingSoonPublicPage";
import LandingPage from "./pages/LandingPage";
import InscriptionPage from "./pages/InscriptionPage";
import ConditionsPage from "./pages/ConditionsPage";
import MentionsLegalesPage from "./pages/MentionsLegalesPage";
import ProfilPage from "./pages/ProfilPage";
import AppPage from "./pages/AppPage";
import AdminPage from "./pages/AdminPage";
import AbonnementPage from "./pages/AbonnementPage";
import PaiementRetourPage from "./pages/PaiementRetourPage";
import { SourcesListPage, SourceDetailPage } from "./pages/SourcesPage";
import { ResultatsPage, AVenirPage } from "./pages/MarchesPage";
import DesabonnementPage from "./pages/DesabonnementPage";
import InvitationPage from "./pages/InvitationPage";
import { BuyerDetailPage, BuyersListPage } from "./pages/AcheteursPage";
import { FirmDetailPage, FirmsListPage } from "./pages/EntreprisesPage";
import TenderPage from "./pages/TenderPage";
import { hasSessionHint } from "./lib/session";

// Pages de l'espace connecté : une personne connectée les voit dans la colonne centrale de l'accueil (/app/...), un
// visiteur non connecté garde la page seule (sources et acheteurs sont publics).
function InApp({ to, children }: { to: string; children: React.ReactNode }) {
  const { slug } = useParams();
  return hasSessionHint() ? <Navigate to={slug ? `${to}/${slug}` : to} replace /> : <>{children}</>;
}

// Lien d'un appel d'offres partagé : une personne connectée arrive directement sur sa carte, dans le fil « Appels d'offres » ; un visiteur voit la page publique.
function SharedTender() {
  const { id = "" } = useParams();
  return hasSessionHint() ? <Navigate to={`/app?ao=${encodeURIComponent(id)}`} replace /> : <TenderPage />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/inscription" element={<InscriptionPage />} />
        <Route path="/profil" element={<ProfilPage />} />
        <Route path="/app/*" element={<AppPage />} />
        <Route path="/admin/*" element={<AdminPage />} />
        <Route path="/sources" element={<InApp to="/app/sources"><SourcesListPage /></InApp>} />
        <Route path="/sources/:slug" element={<InApp to="/app/sources"><SourceDetailPage /></InApp>} />
        <Route path="/resultats" element={<InApp to="/app/resultats"><ResultatsPage /></InApp>} />
        <Route path="/a-venir" element={<InApp to="/app/radar"><AVenirPage /></InApp>} />
        <Route path="/acheteurs" element={<InApp to="/app/acheteurs"><BuyersListPage /></InApp>} />
        <Route path="/acheteurs/:slug" element={<InApp to="/app/acheteurs"><BuyerDetailPage /></InApp>} />
        <Route path="/entreprises" element={<InApp to="/app/monde/entreprises"><FirmsListPage /></InApp>} />
        <Route path="/entreprises/:slug" element={<InApp to="/app/monde/entreprises"><FirmDetailPage /></InApp>} />
        <Route path="/ao/:id" element={<SharedTender />} />
        {/* « Mes photos » est retirée (05/10/2026) : la photo de profil est dans /app/profil, le logo d'entreprise dans /app/organisation. */}
        <Route path="/photos" element={<Navigate to="/app/profil" replace />} />
        <Route path="/organisation" element={<Navigate to="/app/organisation" replace />} />
        <Route path="/desabonnement" element={<DesabonnementPage />} />
        <Route path="/equipe/invitation" element={<InvitationPage />} />
        <Route path="/equipe" element={<Navigate to="/app/compte" replace />} />
        <Route path="/alertes" element={<Navigate to="/app/alertes" replace />} />
        <Route path="/abonnement" element={<AbonnementPage />} />
        <Route path="/compte" element={<Navigate to="/app/compte" replace />} />
        <Route path="/paiement/retour" element={<PaiementRetourPage />} />
        <Route path="/conditions" element={<ConditionsPage />} />
        {/* Ancienne route des conditions (autre branche) : redirigée vers la page unique. */}
        <Route path="/conditions-utilisation" element={<Navigate to="/conditions" replace />} />
        <Route path="/mentions-legales" element={<MentionsLegalesPage />} />
        {/* Ancien lien de réinitialisation (emails déjà envoyés) : la réinitialisation se fait maintenant
            par code dans la page de connexion. */}
        <Route path="/reinitialiser-mot-de-passe" element={<Navigate to="/inscription" replace />} />
        {/* Pages publiques liées par l'accueil mais pas encore construites (25/12/2026) : page d'attente. */}
        <Route path="/a-propos" element={<ComingSoonPublicPage title="À propos" />} />
        <Route path="/appels-d-offres" element={<ComingSoonPublicPage title="Appels d'offres" />} />
        <Route path="/publier" element={<ComingSoonPublicPage title="Publier un appel d'offres" />} />
        <Route path="/tarifs" element={<ComingSoonPublicPage title="Tarifs" />} />
        <Route path="*" element={<ComingSoonPublicPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
