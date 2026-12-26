import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import SiteApp from "./SiteApp";
import { startVersionWatch } from "./lib/version";

// Point d'entrée du site public (aomakity.com). Pas de renouvellement de session ici : on ne s'y connecte pas.
startVersionWatch();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SiteApp />
  </StrictMode>
);
