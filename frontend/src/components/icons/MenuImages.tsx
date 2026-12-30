// Icônes des onglets « Organisation » et « Notifications » de l'espace émetteur : images fournies par Kevin (30/12/2026),
// réduites à 96 px. Même taille que TendersIcon et WalletIcon.
type Props = { className?: string };

export function OrganisationIcon({ className = "" }: Props) {
  return <img src="/brand/organisation.webp" alt="" width={24} height={24} className={`${className} scale-115 object-contain`} />;
}

export function BellIcon({ className = "" }: Props) {
  return <img src="/brand/notifications.webp" alt="" width={24} height={24} className={`${className} scale-115 object-contain`} />;
}
