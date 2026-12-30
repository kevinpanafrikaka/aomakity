// Icônes des onglets « Organisation » et « Notifications » de l'espace émetteur : images fournies par Kevin (30/12/2026),
// réduites à 96 px. Même taille que TendersIcon et WalletIcon.
type Props = { className?: string };

export function OrganisationIcon({ className = "" }: Props) {
  return <img src="/brand/organisation.webp" alt="" width={24} height={24} className={`${className} scale-115 object-contain`} />;
}

export function BellIcon({ className = "" }: Props) {
  return <img src="/brand/notifications.webp" alt="" width={24} height={24} className={`${className} scale-115 object-contain`} />;
}

// Icônes à l'intérieur de la page Organisation : planche fournie par Kevin (30/12/2026), découpée, 112 px.
export type OrgIconName = "type" | "effectif" | "creation" | "siege" | "identifiants" | "email" | "web" | "verification" | "reseaux";

export function OrgIcon({ name, className = "h-6 w-6" }: Props & { name: OrgIconName }) {
  return <img src={`/brand/organisation/${name}.webp`} alt="" width={24} height={24} className={`${className} shrink-0 object-contain`} />;
}
