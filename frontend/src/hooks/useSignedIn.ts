import { useEffect, useState } from "react";
import { fetchMyProfile } from "../lib/api";
import { hasSessionHint } from "../lib/session";
import { TARGET } from "../lib/urls";

// « Cet utilisateur a-t-il déjà une session ? » — sert à la page d'accueil publique (bouton « Ouvrir mon espace »).
// Sans indice local de connexion, aucune requête n'est faite (visiteur anonyme). La vérification est partagée entre
// les composants de la page (une seule requête).
let check: Promise<boolean> | null = null;

function checkSignedIn(): Promise<boolean> {
  check ??= fetchMyProfile()
    .then((profile) => profile !== null)
    .catch(() => false)
    .finally(() => {
      setTimeout(() => (check = null), 5000);
    });
  return check;
}

// Sur le site public (aomakity.com), on se fie au seul indice (cookie partagé) sans appeler l'API : le site ne renouvelle
// pas la session, et un renouvellement lancé depuis deux espaces à la fois pourrait déconnecter la personne. Si la
// session a expiré entre-temps, « Ouvrir mon espace » mène simplement à la page de connexion de l'app.
export function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(() => TARGET === "site" && hasSessionHint());
  useEffect(() => {
    if (TARGET === "site" || !hasSessionHint()) return;
    let cancelled = false;
    void checkSignedIn().then((value) => !cancelled && setSignedIn(value));
    return () => {
      cancelled = true;
    };
  }, []);
  return signedIn;
}
