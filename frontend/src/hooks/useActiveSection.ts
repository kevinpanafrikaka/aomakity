import { useEffect, useState } from "react";

// Scroll-spy : surveille une bande fine autour du milieu de l'écran (rootMargin) plutôt que
// tout le viewport — évite qu'une section trop haute déclenche l'observer avant d'être
// vraiment "la section regardée". Met à jour l'URL via replaceState (pas de saut, pas
// d'entrée dans l'historique) chaque fois que la section active change.
export function useActiveSection(ids: string[]): string | null {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const elements = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ids]);

  useEffect(() => {
    if (!active) return;
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${active}`);
  }, [active]);

  return active;
}
