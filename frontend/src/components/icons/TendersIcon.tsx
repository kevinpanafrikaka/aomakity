// Icône de l'onglet « Suivi des AO » : deux avis superposés, image fournie par Kevin (29/12/2026), détourée et réduite à
// 96 px. Un peu plus grande que les icônes au trait (22 px au lieu de 20) pour garder ses trois lignes lisibles.
export default function TendersIcon({ className = "" }: { className?: string }) {
  return <img src="/brand/suivi-des-ao.webp" alt="" width={24} height={24} className={`${className} scale-115 object-contain`} />;
}
