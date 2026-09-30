import { createContext, useContext, type ReactNode } from "react";

// Pages de l'espace connecté (sources, acheteurs, résultats, alertes, abonnement) : elles s'affichent soit seules
// (visiteur non connecté, ancien lien), soit dans la deuxième colonne de l'accueil, colonne de gauche visible.
// Le contexte dit dans quel cas on est : dans la colonne, on saute l'en-tête et le cadre plein écran de la page.
const EmbeddedContext = createContext(false);

export const EmbeddedProvider = ({ children }: { children: ReactNode }) => <EmbeddedContext.Provider value={true}>{children}</EmbeddedContext.Provider>;

export const useEmbedded = () => useContext(EmbeddedContext);

// Cadre commun : en-tête + contenu centré quand la page est seule ; contenu nu dans la colonne.
export function Frame({ outerClass, header, mainClass, children }: { outerClass: string; header: ReactNode; mainClass: string; children: ReactNode }) {
  if (useEmbedded()) return <div className="pb-6">{children}</div>;
  return (
    <div className={outerClass}>
      {header}
      <main className={mainClass}>{children}</main>
    </div>
  );
}
