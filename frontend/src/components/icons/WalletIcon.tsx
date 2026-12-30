// Icône de l'onglet « Solde » de l'espace émetteur : le portefeuille fourni par Kevin (30/12/2026), le même que « Recharge »
// dans l'historique. La pièce AOM reste à droite, à côté du montant. Même taille que TendersIcon.
export default function WalletIcon({ className = "" }: { className?: string }) {
  return <img src="/aom/recharge.webp" alt="" width={24} height={24} className={`${className} scale-115 object-contain`} />;
}
