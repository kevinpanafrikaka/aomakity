import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import LandingPage from "./pages/LandingPage";
import ComingSoonPublicPage from "./pages/ComingSoonPublicPage";
import AppelsOffresPage from "./pages/AppelsOffresPage";
import AboutPage from "./pages/AboutPage";
import PublishPage from "./pages/PublishPage";
import TarifsPage from "./pages/TarifsPage";
import ConditionsPage from "./pages/ConditionsPage";
import MentionsLegalesPage from "./pages/MentionsLegalesPage";
import LeaveTo from "./components/LeaveTo";
import { appHref } from "./lib/urls";

// Espace « site » (aomakity.com) : accueil et pages publiques. Tout le reste vit sur app.aomakity.com.
// Adresses de l'application tapées ou reçues sur aomakity.com (ex. /ao/123, /inscription) : renvoyées vers l'app.
const APP_PATHS =
  /^\/(app|inscription|profil|ao|sources|acheteurs|entreprises|resultats|a-venir|abonnement|paiement|compte|alertes|equipe|photos|organisation|desabonnement|reinitialiser-mot-de-passe|admin)(\/|$)/;

function NotFoundOrApp() {
  const { pathname } = useLocation();
  return APP_PATHS.test(pathname) ? <LeaveTo base={appHref} /> : <ComingSoonPublicPage />;
}

export default function SiteApp() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        {/* Pages publiques pas encore construites (25/12/2026) : page d'attente. */}
        <Route path="/a-propos" element={<AboutPage />} />
        <Route path="/appels-d-offres" element={<AppelsOffresPage />} />
        <Route path="/publier" element={<PublishPage />} />
        <Route path="/tarifs" element={<TarifsPage />} />
        <Route path="/conditions" element={<ConditionsPage />} />
        <Route path="/mentions-legales" element={<MentionsLegalesPage />} />
        <Route path="*" element={<NotFoundOrApp />} />
      </Routes>
    </BrowserRouter>
  );
}
