import type { SVGProps } from "react";

// Icônes d'interaction propres à AOMakity : trait arrondi (currentColor) + un détail en vert lime.
// Dessinées sur une grille 24×24 ; la taille se règle avec className (ex. « h-4 w-4 »).
const LIME = "#7CB342";

function Base({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function ViewsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Base {...props}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" fill={LIME} stroke={LIME} />
    </Base>
  );
}

export function DownloadsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Base {...props}>
      <path d="M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17" />
      <path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5" stroke={LIME} />
    </Base>
  );
}

export function SavesIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Base {...props}>
      <path d="M6.5 3h11A1.5 1.5 0 0 1 19 4.5V21l-7-4.5L5 21V4.5A1.5 1.5 0 0 1 6.5 3z" />
      <path d="M9 10l2.2 2.2L15 8.5" stroke={LIME} />
    </Base>
  );
}

export function SharesIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Base {...props}>
      <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
      <circle cx="6" cy="12" r="2.5" fill={LIME} stroke={LIME} />
      <circle cx="18" cy="5.5" r="2.5" />
      <circle cx="18" cy="18.5" r="2.5" />
    </Base>
  );
}
