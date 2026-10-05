import { writeFileSync } from "node:fs";
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

// Identifiant de build (05/10/2026) : calculé une seule fois par build, injecté dans le JS (__BUILD_ID__,
// voir lib/version.ts) et écrit dans dist/version.json. Permet à l'appli de détecter qu'une nouvelle
// version a été déployée pendant qu'elle restait ouverte (notamment la PWA iOS, qui suspend le JS en
// arrière-plan au lieu de recharger la page à la réouverture) et de se recharger elle-même.
const BUILD_ID = Date.now().toString(36);

function writeVersionFile(): Plugin {
  return {
    name: "write-version-file",
    closeBundle() {
      writeFileSync(join(process.cwd(), "dist", "version.json"), JSON.stringify({ build: BUILD_ID }));
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), writeVersionFile()],
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
});
