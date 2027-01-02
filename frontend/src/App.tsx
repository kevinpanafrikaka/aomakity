import ComingSoonPublicPage from "./pages/ComingSoonPublicPage";
import { BrowserRouter, Navigate, Routes, Route, useParams } from "react-router-dom";
import InscriptionPage from "./pages/InscriptionPage";
import ConditionsPage from "./pages/ConditionsPage";
import MentionsLegalesPage from "./pages/MentionsLegalesPage";
import ProfilPage from "./pages/ProfilPage";
import AppPage from "./pages/AppPage";
import IssuerApp from "./emetteur/IssuerApp";
import AbonnementPage from "./pages/AbonnementPage";
import { SourcesListPage, SourceDetailPage } from "./pages/SourcesPage";
import { ResultatsPage, AVenirPage } from "./pages/MarchesPage";
import DesabonnementPage from "./pages/DesabonnementPage";
import InvitationPage from "./pages/InvitationPage";
import { BuyerDetailPage, BuyersListPage } from "./pages/AcheteursPage";
import { FirmDetailPage, FirmsListPage } from "./pages/EntreprisesPage";
import TenderPage from "./pages/TenderPage";
import { hasSessionHint } from "./lib/session";
import LeaveTo from "./components/LeaveTo";
import { adminHref, siteHref } from "./lib/urls";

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

// Racine de app.aomakity.com : une personne connectée va dans son espace, un visiteur sur l'accueil public (aomakity.com).
function AppHome() {
  return hasSessionHint() ? <Navigate to="/app" replace /> : <LeaveTo base={siteHref} keepPath={false} />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<AppHome />} />
        <Route path="/inscription" element={<InscriptionPage />} />
        <Route path="/profil" element={<ProfilPage />} />
        <Route path="/app/emetteur/*" element={<IssuerApp />} />
        <Route path="/app/*" element={<AppPage />} />
        {/* Séparation en 3 espaces (25/12/2026) : l'administration est sur admin.aomakity.com. */}
        <Route path="/admin/*" element={<LeaveTo base={adminHref} />} />
        <Route path="/sources" element={<InApp to="/app/sources"><SourcesListPage /></InApp>} />
        <Route path="/sources/:slug" element={<InApp to="/app/sources"><SourceDetailPage /></InApp>} />
        <Route path="/resultats" element={<InApp to="/app/resultats"><ResultatsPage /></InApp>} />
        <Route path="/a-venir" element={<InApp to="/app/radar"><AVenirPage /></InApp>} />
        <Route path="/acheteurs" element={<InApp to="/app/acheteurs"><BuyersListPage /></InApp>} />
        <Route path="/acheteurs/:slug" element={<InApp to="/app/acheteurs"><BuyerDetailPage /></InApp>} />
        <Route path="/entreprises" element={<InApp to="/app/monde/entreprises"><FirmsListPage /></InApp>} />
        <Route path="/entreprises/:slug" element={<InApp to="/app/monde/entreprises"><FirmDetailPage /></InApp>} />
        <Route path="/ao/:id" element={<SharedTender />} />
        {/* « Mes photos » est retirée (05/10/2026) : la photo de profil est dans n'existe plus (02/01/2027), le logo est dans /app/organisation. */}
        <Route path="/photos" element={<Navigate to="/app/organisation" replace />} />
        <Route path="/organisation" element={<Navigate to="/app/organisation" replace />} />
        <Route path="/desabonnement" element={<DesabonnementPage />} />
        <Route path="/equipe/invitation" element={<InvitationPage />} />
        <Route path="/equipe" element={<Navigate to="/app/solde" replace />} />
        <Route path="/alertes" element={<Navigate to="/app/alertes" replace />} />
        <Route path="/abonnement" element={<AbonnementPage />} />
        <Route path="/compte" element={<Navigate to="/app/solde" replace />} />
        <Route path="/paiement/retour" element={<Navigate to="/app/solde" replace />} />
        <Route path="/conditions" element={<ConditionsPage />} />
        {/* Ancienne route des conditions (autre branche) : redirigée vers la page unique. */}
        <Route path="/conditions-utilisation" element={<Navigate to="/conditions" replace />} />
        <Route path="/mentions-legales" element={<MentionsLegalesPage />} />
        {/* Ancien lien de réinitialisation (emails déjà envoyés) : la réinitialisation se fait maintenant
            par code dans la page de connexion. */}
        <Route path="/reinitialiser-mot-de-passe" element={<Navigate to="/inscription" replace />} />
        {/* Pages publiques : elles vivent sur aomakity.com (séparation du 25/12/2026). */}
        <Route path="/a-propos" element={<LeaveTo base={siteHref} />} />
        <Route path="/appels-d-offres" element={<LeaveTo base={siteHref} />} />
        <Route path="/publier" element={<LeaveTo base={siteHref} />} />
        <Route path="/tarifs" element={<LeaveTo base={siteHref} />} />
        {/* Adresse inconnue : page « introuvable » ici même (pas de renvoi vers aomakity.com, pour éviter une boucle). */}
        <Route path="*" element={<ComingSoonPublicPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
