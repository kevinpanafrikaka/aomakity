import { useEffect, useState } from "react";
import { fetchMyProfile } from "../lib/api";
import { hasSessionHint } from "../lib/session";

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

export function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (!hasSessionHint()) return;
    let cancelled = false;
    void checkSignedIn().then((value) => !cancelled && setSignedIn(value));
    return () => {
      cancelled = true;
    };
  }, []);
  return signedIn;
}
