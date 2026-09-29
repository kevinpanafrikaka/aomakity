// Badge « source vérifiée » : rosette bleue avec coche blanche, comme les badges de vérification que les gens
// connaissent. Volontairement bleu (et non lime) pour ne pas se confondre avec les accents d'AOMakity.
const POINTS = 16;
const SEAL = Array.from({ length: POINTS * 2 }, (_, i) => {
  const radius = i % 2 === 0 ? 11.5 : 9.6;
  const angle = (Math.PI * i) / POINTS - Math.PI / 2;
  return `${(12 + radius * Math.cos(angle)).toFixed(2)},${(12 + radius * Math.sin(angle)).toFixed(2)}`;
}).join(" ");

export default function VerifiedBadge({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`} role="img" aria-label="Source vérifiée par AOMakity">
      <title>Source vérifiée par AOMakity</title>
      <polygon points={SEAL} fill="#1B7FE0" stroke="#1B7FE0" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M7.6 12.4l3 3 5.8-6.2" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
