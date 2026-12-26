import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import AdminApp from "./AdminApp";
import { installSessionRefresh } from "./lib/session";
import { startVersionWatch } from "./lib/version";

// Point d'entrée de l'administration (admin.aomakity.com).
installSessionRefresh();
startVersionWatch();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>
);
