import logoSombre from "../assets/logo/aomakity-sombre.webp";
import logoClair from "../assets/logo/aomakity-clair.webp";

// Logo AOMakity (21/10/2026) : remplace le texte « AOMakity. » écrit en Fraunces. Deux versions : « sombre » (lettres vert foncé,
// pour les fonds clairs) et « clair » (lettres blanches, pour les fonds sombres). Les continents du globe sont transparents : le
// logo prend la couleur du fond, d'où l'obligation de choisir la bonne version.
//  - tone="auto" : sombre sur fond clair, clair dans l'espace connecté en mode sombre (classe .dark d'un ancêtre) ;
//  - tone="clair" : toujours la version claire (pied de page, panneaux et photos sombres).
// Largeur et hauteur de l'image : 640 × 124, la hauteur affichée (className) fixe la taille, la largeur suit.
export default function Logo({ tone = "auto", className = "h-7" }: { tone?: "auto" | "clair"; className?: string }) {
  if (tone === "clair") {
    return <img src={logoClair} alt="AOMakity" width={640} height={124} className={`block w-auto select-none ${className}`} />;
  }
  return (
    <>
      <img src={logoSombre} alt="AOMakity" width={640} height={124} className={`block w-auto select-none dark:hidden ${className}`} />
      <img src={logoClair} alt="" aria-hidden="true" width={640} height={124} className={`hidden w-auto select-none dark:block ${className}`} />
    </>
  );
}
