// Icônes des onglets « Organisation » et « Notifications » de l'espace émetteur : images fournies par Kevin (30/12/2026),
// réduites à 96 px. Même taille que TendersIcon et WalletIcon.
type Props = { className?: string };

export function OrganisationIcon({ className = "" }: Props) {
  return <img src="/brand/organisation.webp" alt="" width={24} height={24} className={`${className} scale-115 object-contain`} />;
}

export function BellIcon({ className = "" }: Props) {
  return <img src="/brand/notifications.webp" alt="" width={24} height={24} className={`${className} scale-115 object-contain`} />;
}

// Icônes des notifications : planche fournie par Kevin (30/12/2026), découpée, 112 px. candidature, cloture, evaluer, resultat et
// report attendent leurs messages (dépôt des candidatures en ligne).
export type NoticeIconName = "annonce" | "candidature" | "cloture" | "evaluer" | "resultat" | "report" | "rapport" | "rappel" | "suivi";

export function NoticeIcon({ name, className = "h-9 w-9" }: Props & { name: NoticeIconName }) {
  return <img src={`/brand/notifications/${name}.webp`} alt="" width={36} height={36} className={`${className} shrink-0 object-contain`} />;
}

// Icônes à l'intérieur de la page Organisation : planche fournie par Kevin (30/12/2026), découpée, 112 px.
export type OrgIconName = "type" | "effectif" | "creation" | "siege" | "identifiants" | "email" | "web" | "verification" | "reseaux";

export function OrgIcon({ name, className = "h-6 w-6" }: Props & { name: OrgIconName }) {
  return <img src={`/brand/organisation/${name}.webp`} alt="" width={24} height={24} className={`${className} shrink-0 object-contain`} />;
}

// Icônes des pièces d'un dossier : planche fournie par Kevin (30/12/2026), découpée, 112 px. L'émetteur écrit librement le nom d'une
// pièce : l'icône est choisie d'après les mots du nom, dans cet ordre (le premier qui convient gagne), sinon celle du « Suivi des AO ».
const PIECES: [RegExp, string][] = [
  [/\b(caution|garantie bancaire|garantie de|garantie d')/, "garantie"],
  [/\b(cv|curriculum|personnel|experts?|equipe)\b/, "cv"],
  [/\b(references?|experiences?|travaux similaires|prestations similaires|missions similaires)\b/, "references"],
  [/\b(planning|calendrier|chronogramme|delais?)\b/, "planning"],
  [/\b(financiere?s?|prix|devis|bordereau|budget|dqe|bpu)\b/, "financiere"],
  [/\b(fiches?|catalogue|echantillons?|produits?|prospectus)\b/, "produits"],
  [/\b(rccm|nif|registre|immatriculation|statuts)\b/, "immatriculation"],
  [/\b(attestations?|certificats?|quitus|agrements?|declaration|autorisation)\b/, "attestation"],
  [/\b(techniques?|methodologie|memoire)\b/, "technique"],
];

export function pieceIcon(label: string): string | null {
  const text = label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'");
  return PIECES.find(([words]) => words.test(text))?.[1] ?? null;
}

export function PieceIcon({ label, className = "h-7 w-7" }: Props & { label: string }) {
  const name = pieceIcon(label);
  return (
    <img src={name ? `/brand/pieces/${name}.webp` : "/brand/suivi-des-ao.webp"} alt="" width={28} height={28} className={`${className} shrink-0 object-contain`} />
  );
}
