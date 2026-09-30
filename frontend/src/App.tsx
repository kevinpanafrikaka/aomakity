import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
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
import AlertesPage from "./pages/AlertesPage";
import { ResultatsPage, AVenirPage } from "./pages/MarchesPage";
import DesabonnementPage from "./pages/DesabonnementPage";
import { BuyerDetailPage, BuyersListPage } from "./pages/AcheteursPage";
import TenderPage from "./pages/TenderPage";
import CompteAbonnementPage from "./pages/CompteAbonnementPage";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/inscription" element={<InscriptionPage />} />
        <Route path="/profil" element={<ProfilPage />} />
        <Route path="/app" element={<AppPage />} />
        <Route path="/sources" element={<SourcesListPage />} />
        <Route path="/sources/:slug" element={<SourceDetailPage />} />
        <Route path="/resultats" element={<ResultatsPage />} />
        <Route path="/a-venir" element={<AVenirPage />} />
        <Route path="/acheteurs" element={<BuyersListPage />} />
        <Route path="/acheteurs/:slug" element={<BuyerDetailPage />} />
        <Route path="/ao/:id" element={<TenderPage />} />
        <Route path="/photos" element={<PhotosPage />} />
        <Route path="/desabonnement" element={<DesabonnementPage />} />
        <Route path="/alertes" element={<AlertesPage />} />
        <Route path="/abonnement" element={<AbonnementPage />} />
        <Route path="/compte" element={<CompteAbonnementPage />} />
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
