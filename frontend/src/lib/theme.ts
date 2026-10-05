// Mode sombre (05/10/2026) : scopé à l'espace connecté (voir index.css, @custom-variant dark) — la préférence
// est mémorisée séparément du reste de l'appareil (pas de lien avec les réglages système au-delà du premier essai).
export type ThemeMode = "light" | "dark";
const KEY = "makony:theme";

function readStored(): ThemeMode | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

function readSystem(): ThemeMode {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

// Appelé une seule fois par rendu (useState(getInitialTheme)) : le réglage choisi par l'utilisateur prime,
// sinon on part de la préférence système de son appareil.
export function getInitialTheme(): ThemeMode {
  return readStored() ?? readSystem();
}

export function storeTheme(mode: ThemeMode): void {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // stockage indisponible (navigation privée...) : le choix ne survivra pas à la session, sans conséquence grave.
  }
}
