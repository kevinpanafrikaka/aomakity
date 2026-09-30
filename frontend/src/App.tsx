import { BrowserRouter, Navigate, Routes, Route, useParams } from "react-router-dom";
import LandingPage from "./pages/LandingPage";
import InscriptionPage from "./pages/InscriptionPage";
import ConditionsPage from "./pages/ConditionsPage";
import MentionsLegalesPage from "./pages/MentionsLegalesPage";
import ProfilPage from "./pages/ProfilPage";
import AppPage from "./pages/AppPage";
import AbonnementPage from "./pages/AbonnementPage";
import PaiementRetourPage from "./pages/PaiementRetourPage";
import { SourcesListPage, SourceDetailPage } from "./pages/SourcesPage";
import PhotosPage from "./pages/PhotosPage";
import { ResultatsPage, AVenirPage } from "./pages/MarchesPage";
import DesabonnementPage from "./pages/DesabonnementPage";
import { BuyerDetailPage, BuyersListPage } from "./pages/AcheteursPage";
import TenderPage from "./pages/TenderPage";
import { hasSessionHint } from "./lib/session";

// Pages de l'espace connecté : une personne connectée les voit dans la colonne centrale de l'accueil (/app/...), un
// visiteur non connecté garde la page seule (sources et acheteurs sont publics).
function InApp({ to, children }: { to: string; children: React.ReactNode }) {
  const { slug } = useParams();
  return hasSessionHint() ? <Navigate to={slug ? `${to}/${slug}` : to} replace /> : <>{children}</>;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/inscription" element={<InscriptionPage />} />
        <Route path="/profil" element={<ProfilPage />} />
        <Route path="/app/*" element={<AppPage />} />
        <Route path="/sources" element={<InApp to="/app/sources"><SourcesListPage /></InApp>} />
        <Route path="/sources/:slug" element={<InApp to="/app/sources"><SourceDetailPage /></InApp>} />
        <Route path="/resultats" element={<InApp to="/app/resultats"><ResultatsPage /></InApp>} />
        <Route path="/a-venir" element={<AVenirPage />} />
        <Route path="/acheteurs" element={<InApp to="/app/acheteurs"><BuyersListPage /></InApp>} />
        <Route path="/acheteurs/:slug" element={<InApp to="/app/acheteurs"><BuyerDetailPage /></InApp>} />
        <Route path="/ao/:id" element={<TenderPage />} />
        <Route path="/photos" element={<PhotosPage />} />
        <Route path="/desabonnement" element={<DesabonnementPage />} />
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
      </Routes>
    </BrowserRouter>
  );
}

export default App;
