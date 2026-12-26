import { writeFileSync } from "node:fs";
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

// Identifiant de build (05/10/2026) : calculé une seule fois par build, injecté dans le JS (__BUILD_ID__,
// voir lib/version.ts) et écrit dans <dossier de sortie>/version.json. Permet à l'appli de détecter qu'une nouvelle
// version a été déployée pendant qu'elle restait ouverte (notamment la PWA iOS, qui suspend le JS en
// arrière-plan au lieu de recharger la page à la réouverture) et de se recharger elle-même.
const BUILD_ID = Date.now().toString(36);

// Trois espaces construits à partir du même code (décision de Kevin, 25/12/2026), un worker chacun :
//   AOM_TARGET=site  → dist-site/  (worker « site », aomakity.com)
//   AOM_TARGET=app   → dist/       (worker « frontend », app.aomakity.com ; valeur par défaut)
//   AOM_TARGET=admin → dist-admin/ (worker « admin », admin.aomakity.com)
// Chaque construction part de son propre point d'entrée (src/main-<espace>.tsx) : un espace ne contient que le
// code de ses pages et de ce qui est commun.
const TARGETS = ["site", "app", "admin"] as const;
type Target = (typeof TARGETS)[number];
const target = (process.env.AOM_TARGET ?? "app") as Target;
if (!TARGETS.includes(target)) throw new Error(`AOM_TARGET inconnu : ${target} (site, app ou admin)`);
const outDir = target === "app" ? "dist" : `dist-${target}`;
const entry = target === "app" ? "/src/main.tsx" : `/src/main-${target}.tsx`;

function writeVersionFile(): Plugin {
  return {
    name: "write-version-file",
    closeBundle() {
      writeFileSync(join(process.cwd(), outDir, "version.json"), JSON.stringify({ build: BUILD_ID }));
    },
  };
}

// index.html charge /src/main.tsx ; pour le site et l'admin, on remplace par leur point d'entrée.
function pickEntry(): Plugin {
  return {
    name: "pick-entry",
    transformIndexHtml: {
      order: "pre",
      handler: (html) => html.replace('src="/src/main.tsx"', `src="${entry}"`),
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), writeVersionFile(), pickEntry()],
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
    __AOM_TARGET__: JSON.stringify(target),
  },
  build: { outDir, emptyOutDir: true },
});
