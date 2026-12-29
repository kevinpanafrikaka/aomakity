// Icône maison de l'onglet des AO de l'émetteur : une pile d'avis (celui du dessus en vert AOMakity, comme le « + » et la
// pièce du menu). Le contour suit la couleur du texte, donc aussi le mode sombre.
export default function TendersIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M8 6V4.5a2 2 0 0 1 2-2h6l4.5 4.5v9a2 2 0 0 1-2 2H17" />
      <rect x="3.5" y="6.5" width="12.5" height="15" rx="2" fill="#7cb342" stroke="#7cb342" />
      <path d="M7 11.5h5.5M7 15h5.5M7 18.2h3" stroke="#16211a" strokeWidth={1.7} />
    </svg>
  );
}
