import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import LandingPage from "./pages/LandingPage";
import InscriptionPage from "./pages/InscriptionPage";
import ConditionsPage from "./pages/ConditionsPage";
import MentionsLegalesPage from "./pages/MentionsLegalesPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/inscription" element={<InscriptionPage />} />
        <Route path="/conditions" element={<ConditionsPage />} />
        {/* Ancienne route des conditions (autre branche) : redirigée vers la page unique. */}
        <Route path="/conditions-utilisation" element={<Navigate to="/conditions" replace />} />
        <Route path="/mentions-legales" element={<MentionsLegalesPage />} />
        <Route path="/reinitialiser-mot-de-passe" element={<ResetPasswordPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
