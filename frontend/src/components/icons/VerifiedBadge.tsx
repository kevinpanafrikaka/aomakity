// Badge « source vérifiée » : rosette bleue avec coche blanche, comme les badges de vérification que les gens
// connaissent. Volontairement bleu (et non lime) pour ne pas se confondre avec les accents d'AOMakity.
const POINTS = 16;
export const SEAL = Array.from({ length: POINTS * 2 }, (_, i) => {
  const radius = i % 2 === 0 ? 11.5 : 9.6;
  const angle = (Math.PI * i) / POINTS - Math.PI / 2;
  return `${(12 + radius * Math.cos(angle)).toFixed(2)},${(12 + radius * Math.sin(angle)).toFixed(2)}`;
}).join(" ");

// Deux badges (13/10/2026, décision de Kevin) : bleu = vérifié par AOMakity (fiche créée et contrôlée par l'équipe),
// vert = Page vérifiée par l'entreprise elle-même (email Telemo ou document RCCM). Même forme, deux couleurs.
export type BadgeTone = "blue" | "green";
export const BADGE_LABEL: Record<BadgeTone, string> = {
  blue: "Fiche vérifiée par AOMakity",
  green: "Page vérifiée par l'entreprise",
};
const BADGE_COLOR: Record<BadgeTone, string> = { blue: "#1B7FE0", green: "#1F9D55" };

export default function VerifiedBadge({ className = "h-4 w-4", tone = "blue" }: { className?: string; tone?: BadgeTone }) {
  const color = BADGE_COLOR[tone];
  return (
    <svg viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`} role="img" aria-label={BADGE_LABEL[tone]}>
      <title>{BADGE_LABEL[tone]}</title>
      <polygon points={SEAL} fill={color} stroke={color} strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M7.6 12.4l3 3 5.8-6.2" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
