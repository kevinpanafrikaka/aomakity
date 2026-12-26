import { useEffect, useLayoutEffect, useRef, useState } from "react";

// Mot qui change dans le titre de l'accueil (décision de Kevin, 26/12/2026 : 3 mots courts,
// pour que le titre tienne sur 2 lignes sur ordinateur).
// Animation adoucie (26/12/2026, demande de Kevin) : l'ancien mot glisse vers le haut en s'effaçant,
// le nouveau arrive par le bas, et la largeur du mot s'ajuste en douceur pour que la suite du titre
// glisse au lieu de sauter. Les lecteurs d'écran lisent le titre complet porté par le <h1> (aria-label).
const WORDS = [
  "appels d'offres",
  "marchés publics",
  "appels à projets",
];
const DELAY_MS = 3500;
const OUT_MS = 350; // doit correspondre à la durée de .word-out dans index.css

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

// reserve : la boîte garde la largeur du mot le plus long, pour que le titre ne change jamais de nombre de lignes
// (à utiliser quand le mot finit sa ligne, sinon un vide apparaît après les mots courts).
export default function RotatingWord({ className = "", words = WORDS, reserve = false }: { className?: string; words?: string[]; reserve?: boolean }) {
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [widths, setWidths] = useState<number[]>([]);
  const measures = useRef<(HTMLSpanElement | null)[]>([]);

  // Largeur de chaque mot, mesurée dans la vraie police (et remesurée si l'écran change de taille).
  useLayoutEffect(() => {
    const measure = () => setWidths(measures.current.map((el) => (el ? el.getBoundingClientRect().width : 0)));
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let outTimer = 0;
    const id = window.setInterval(() => {
      setLeaving(true);
      outTimer = window.setTimeout(() => {
        setIndex((i) => (i + 1) % words.length);
        setLeaving(false);
      }, OUT_MS);
    }, DELAY_MS);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(outTimer);
    };
  }, []);

  // La largeur part vers celle du mot suivant dès que l'ancien commence à s'effacer :
  // quand le nouveau apparaît, la place est déjà presque prête et il ne chevauche pas « de ».
  const width = reserve ? Math.max(0, ...widths) : widths[leaving ? (index + 1) % words.length : index];

  return (
    <span
      className={`word-box relative inline-block whitespace-nowrap align-bottom ${className}`}
      style={width ? { width: `${width}px` } : undefined}
      aria-hidden="true"
    >
      {words.map((word, i) => (
        <span
          key={word}
          ref={(el) => {
            measures.current[i] = el;
          }}
          className="invisible absolute left-0 top-0 whitespace-nowrap"
        >
          {word}
        </span>
      ))}
      <span key={index} className={`inline-block ${leaving ? "word-out" : "word-in"}`}>
        {words[index]}
      </span>
    </span>
  );
}
