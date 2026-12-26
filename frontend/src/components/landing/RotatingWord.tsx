import { useEffect, useState } from "react";

// Mot qui change dans le titre de l'accueil (décision de Kevin, 26/12/2026 : 3 mots courts,
// pour que le titre tienne sur 2 lignes sur ordinateur).
// Les lecteurs d'écran lisent le titre complet porté par le <h1> (aria-label).
const WORDS = [
  "appels d'offres",
  "marchés publics",
  "appels à projets",
];
const DELAY_MS = 2800;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export default function RotatingWord({ className = "" }: { className?: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % WORDS.length), DELAY_MS);
    return () => window.clearInterval(id);
  }, []);

  // Seul le mot affiché est rendu : les 3 mots ont presque la même longueur, donc le titre
  // ne bouge presque pas, et il n'y a pas de grand espace vide après un mot plus court.
  return (
    <span key={index} className={`hero-fade inline-block ${className}`} aria-hidden="true">
      {WORDS[index]}
    </span>
  );
}
