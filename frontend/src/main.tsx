import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { installSessionRefresh } from "./lib/session";
import { startVersionWatch } from "./lib/version";

installSessionRefresh();
startVersionWatch();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
