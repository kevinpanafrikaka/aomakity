import { useEffect, useState } from "react";

// Mot qui change dans le titre de l'accueil (décision de Kevin, 26/12/2026).
// Tous les mots sont empilés dans la même case : la case prend la taille du plus
// long, donc le titre ne saute pas quand le mot change. Seul le mot affiché est
// visible ; les lecteurs d'écran lisent le titre complet porté par le <h1>.
const WORDS = [
  "appels d'offres",
  "marchés publics",
  "avis à manifestation d'intérêt",
  "financements de projets",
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

  return (
    <span className={`grid ${className}`} aria-hidden="true">
      {WORDS.map((word, i) => (
        <span
          key={word}
          className={`[grid-area:1/1] transition-[opacity,transform] duration-500 ease-out ${
            i === index ? "translate-y-0 opacity-100" : i === (index + WORDS.length - 1) % WORDS.length ? "-translate-y-3 opacity-0" : "translate-y-3 opacity-0"
          }`}
        >
          {word}
        </span>
      ))}
    </span>
  );
}
