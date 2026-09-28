import type { AnchorHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary";

interface ButtonProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: ButtonVariant;
}

// Spécification exacte fournie par Kevin le 26/09/2026 (reprise du site Efficience
// Globale) — border-radius 4px (pas un pill), padding 28px/14px, Source Sans 3 semibold
// 15px, transition UNIQUEMENT sur transform (le changement de couleur au survol doit
// rester instantané, non animé — d'où pas de `transition-colors`), scale(0.97) au clic.
const BASE =
  "inline-flex items-center justify-center rounded px-7 py-3.5 text-[15px] font-semibold transition-transform duration-150 active:scale-[0.97] cursor-pointer";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-lime text-ink hover:bg-[#9ccc65]",
  // Conçu uniquement pour fond sombre/photo — illisible sur fond blanc (bordure et fond
  // quasi transparents). Ne jamais utiliser sur une section à fond clair.
  secondary:
    "bg-transparent text-white border-[1.5px] border-white/40 backdrop-blur-sm hover:bg-white/10 hover:border-white",
};

export default function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  return <a className={`${BASE} ${VARIANTS[variant]} ${className}`} {...props} />;
}
