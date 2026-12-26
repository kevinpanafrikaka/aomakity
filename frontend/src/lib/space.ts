// Espace choisi à l'inscription (26/12/2026, décision de Kevin) : « Trouver et répondre aux AO » (soumissionnaire) ou
// « Publier mes AO » (émetteur). Les boutons du site qui savent déjà ce que veut la personne ajoutent ?espace=… à
// l'adresse d'inscription : le choix est gardé ici le temps de créer le compte, et l'écran « Que veux-tu faire ? »
// est alors sauté.
export type Space = "soumissionnaire" | "emetteur";

const KEY = "makony:espace";

function parse(value: string | null): Space | null {
  return value === "soumissionnaire" || value === "emetteur" ? value : null;
}

// Lit ?espace= dans l'adresse courante et le garde pour la suite du parcours.
export function captureSpaceFromUrl(): void {
  const value = parse(new URLSearchParams(window.location.search).get("espace"));
  if (value) rememberSpace(value);
}

export function rememberSpace(space: Space): void {
  try {
    sessionStorage.setItem(KEY, space);
  } catch {
    // Navigation privée : le choix sera redemandé, sans conséquence.
  }
}

export function readSpace(): Space | null {
  try {
    return parse(sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function forgetSpace(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // rien
  }
}
