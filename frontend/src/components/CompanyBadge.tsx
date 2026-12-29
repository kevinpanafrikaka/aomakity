import { SEAL } from "./icons/VerifiedBadge";

// Badge d'une entreprise inscrite sur AOMakity (choix de Kevin, 26/12/2026) : même rosette, verte si l'entreprise est
// vérifiée (site web + adresse email du même domaine), grise sinon. Le détail se lit au survol.
export default function CompanyBadge({ verified, className = "h-5 w-5" }: { verified: boolean; className?: string }) {
  const label = verified ? "Entreprise vérifiée" : "Entreprise non vérifiée";
  const color = verified ? "#4f7a22" : "#8b958d";
  return (
    <svg viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`} role="img" aria-label={label}>
      <title>{label}</title>
      <polygon points={SEAL} fill={color} stroke={color} strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M7.6 12.4l3 3 5.8-6.2" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
