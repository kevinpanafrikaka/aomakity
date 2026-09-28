import { BrowserRouter, Routes, Route } from "react-router-dom";
import LandingPage from "./pages/LandingPage";
import InscriptionPage from "./pages/InscriptionPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import ConditionsUtilisationPage from "./pages/ConditionsUtilisationPage";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/inscription" element={<InscriptionPage />} />
        <Route path="/reinitialiser-mot-de-passe" element={<ResetPasswordPage />} />
        <Route path="/conditions-utilisation" element={<ConditionsUtilisationPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
