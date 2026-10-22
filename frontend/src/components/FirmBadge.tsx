import { useEffect, useRef, useState } from "react";
import { X } from "./icons/ControlIcons";
import VerifiedBadge, { BADGE_LABEL, type BadgeTone } from "./icons/VerifiedBadge";

// Badge d'une entreprise (13/10/2026) : bleu si la fiche est vérifiée par AOMakity, vert si l'entreprise gère elle-même
// sa Page après vérification (managed_by = 'owner'). Au clic, une carte explique la différence en une phrase.
// `interactive = false` dans les listes dont toute la ligne est un lien (un bouton y serait invalide et déclencherait
// la navigation) : le badge reste visible, l'explication est sur la fiche.
export function badgeToneOf(firm: { verified: number; managed_by?: string | null }): BadgeTone | null {
  if (firm.verified !== 1) return null;
  return firm.managed_by === "owner" ? "green" : "blue";
}

const EXPLANATION: Record<BadgeTone, string> = {
  blue: "Cette fiche a été créée et contrôlée par l'équipe AOMakity à partir de sources officielles.",
  green: "Cette entreprise a prouvé son identité et gère elle-même cette Page.",
};

export default function FirmBadge({
  firm,
  className = "h-4 w-4",
  interactive = true,
}: {
  firm: { verified: number; managed_by?: string | null };
  className?: string;
  interactive?: boolean;
}) {
  const tone = badgeToneOf(firm);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (!tone) return null;
  if (!interactive) return <VerifiedBadge className={className} tone={tone} />;

  return (
    <span ref={root} className="relative inline-flex shrink-0 items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`${BADGE_LABEL[tone]} : voir l'explication`}
        className="inline-flex cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-lime/30"
      >
        <VerifiedBadge className={className} tone={tone} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={BADGE_LABEL[tone]}
          className="fixed inset-x-4 bottom-20 z-[70] rounded-2xl border border-line bg-white p-4 text-left shadow-xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72"
        >
          <div className="flex items-start gap-3">
            <VerifiedBadge className="mt-0.5 h-6 w-6" tone={tone} />
            <div className="min-w-0 flex-1">
              <p className="font-head text-base font-bold leading-snug text-ink">{BADGE_LABEL[tone]}</p>
              <p className="mt-1 text-sm font-normal leading-relaxed text-ink-soft">{EXPLANATION[tone]}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="-m-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-soft hover:bg-line hover:text-ink">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </span>
  );
}
