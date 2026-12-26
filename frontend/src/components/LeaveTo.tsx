import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { leaveTo } from "../lib/urls";

// Envoie le visiteur vers un autre espace du site (aomakity.com, app.aomakity.com ou admin.aomakity.com), en gardant
// le chemin et les paramètres demandés si `keepPath` est vrai. Sert aux anciennes adresses : un lien enregistré ou
// envoyé par email avant la séparation des 3 espaces arrive toujours au bon endroit.
export default function LeaveTo({ base, keepPath = true }: { base: (path: string) => string; keepPath?: boolean }) {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    leaveTo(base(keepPath ? `${pathname}${search}${hash}` : "/"));
  }, [base, keepPath, pathname, search, hash]);
  return null;
}
