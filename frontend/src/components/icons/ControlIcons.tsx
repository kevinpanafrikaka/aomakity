import { useId, type SVGProps } from "react";

// Icônes de contrôle (croix, coche, flèches, chevrons, plus, chargement) dessinées dans le style des icônes de
// navigation : traits épais, bouts et angles arrondis, une seule couleur (`currentColor`). Mêmes propriétés que
// celles de lucide-react (`size`, `strokeWidth`, `className`…), pour remplacer une icône en changeant seulement l'import.
export interface ControlIconProps extends Omit<SVGProps<SVGSVGElement>, "ref"> {
  size?: number | string;
  strokeWidth?: number | string;
}

function stroked(paths: string[], name: string) {
  function Icon({ size = 24, strokeWidth = 3, ...rest }: ControlIconProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...rest}
      >
        {paths.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    );
  }
  Icon.displayName = name;
  return Icon;
}

export const Check = stroked(["M5 12.8l4.6 4.6L19 7"], "Check");
export const X = stroked(["M6.5 6.5l11 11", "M17.5 6.5l-11 11"], "X");
export const Plus = stroked(["M12 5v14", "M5 12h14"], "Plus");
export const ArrowLeft = stroked(["M19 12H5.5", "M11.5 6l-6 6 6 6"], "ArrowLeft");
export const ArrowRight = stroked(["M5 12h13.5", "M12.5 6l6 6-6 6"], "ArrowRight");
export const ChevronDown = stroked(["M6 9.5l6 6 6-6"], "ChevronDown");
export const ChevronRight = stroked(["M9.5 6l6 6-6 6"], "ChevronRight");
// Anneau ouvert : à faire tourner avec `animate-spin`.
export const LoaderCircle = stroked(["M20.5 12a8.5 8.5 0 1 1-5.4-7.9"], "LoaderCircle");

// Disque plein avec une coche en creux (le style plein des autres icônes).
export function CheckCircle2({ size = 24, ...rest }: ControlIconProps) {
  const id = useId();
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" {...rest}>
      <mask id={id}>
        <rect width="24" height="24" fill="#fff" />
        <path d="M7.3 12.6l3.3 3.3 6.2-6.6" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </mask>
      <circle cx="12" cy="12" r="10" mask={`url(#${id})`} />
    </svg>
  );
}
