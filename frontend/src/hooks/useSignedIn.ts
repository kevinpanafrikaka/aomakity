import { useEffect, useState } from "react";
import { fetchMyProfile } from "../lib/api";
import { hasSessionHint, setSessionHint } from "../lib/session";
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

// Sur le site public (aomakity.com), l'indice (cookie partagé) est affiché tout de suite, puis vérifié : une session expirée
// ou un compte supprimé ne doit pas laisser « Ouvrir mon espace ». La question posée à l'API ne renouvelle pas la session
// (un renouvellement lancé depuis deux espaces à la fois pourrait déconnecter la personne). Seule une réponse « non »
// claire efface l'indice : API injoignable ou en erreur, on ne change rien.
let siteCheck: Promise<boolean> | null = null;

function checkSiteSession(): Promise<boolean> {
  siteCheck ??= fetch(`${import.meta.env.VITE_API_URL as string}/api/auth/session`, { credentials: "include" })
    .then((r) => (r.ok ? (r.json() as Promise<{ signedIn?: boolean }>) : {}))
    .then((body: { signedIn?: boolean }) => {
      if (body.signedIn !== false) return true;
      setSessionHint(false);
      return false;
    })
    .catch(() => true);
  return siteCheck;
}

export function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(() => TARGET === "site" && hasSessionHint());
  useEffect(() => {
    if (!hasSessionHint()) return;
    let cancelled = false;
    void (TARGET === "site" ? checkSiteSession() : checkSignedIn()).then((value) => !cancelled && setSignedIn(value));
    return () => {
      cancelled = true;
    };
  }, []);
  return signedIn;
}
