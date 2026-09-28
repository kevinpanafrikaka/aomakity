import { BrowserRouter, Routes, Route } from "react-router-dom";
import LandingPage from "./pages/LandingPage";
import InscriptionPage from "./pages/InscriptionPage";
import ConditionsPage from "./pages/ConditionsPage";
import MentionsLegalesPage from "./pages/MentionsLegalesPage";
import ReinitialiserPage from "./pages/ReinitialiserPage";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/inscription" element={<InscriptionPage />} />
        <Route path="/conditions" element={<ConditionsPage />} />
        <Route path="/mentions-legales" element={<MentionsLegalesPage />} />
        <Route path="/reinitialiser" element={<ReinitialiserPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
