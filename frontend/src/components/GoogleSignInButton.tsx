import { useEffect, useRef } from "react";
import { googleAuth } from "../lib/api";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string;

// Google n'accepte qu'une largeur comprise entre 200 et 400 px pour son bouton.
const MIN_WIDTH = 200;
const MAX_WIDTH = 400;

// Le script Google Identity Services (index.html) attache `window.google` de façon globale
// — pas de types officiels pour ce script chargé hors npm, on ne déclare que ce qu'on utilise.
interface GoogleIdCredentialResponse {
  credential: string;
}
interface GoogleAccountsId {
  initialize(config: { client_id: string; callback: (response: GoogleIdCredentialResponse) => void }): void;
  renderButton(
    parent: HTMLElement,
    options: { theme: string; size: string; width: number; text: string; shape: string; logo_alignment: string }
  ): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } };
  }
}

interface GoogleSignInButtonProps {
  onSuccess: (isNewUser: boolean) => void;
  onError: (message: string) => void;
}

export default function GoogleSignInButton({ onSuccess, onError }: GoogleSignInButtonProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let cancelled = false;

    async function handleCredential(response: GoogleIdCredentialResponse) {
      try {
        const { isNewUser } = await googleAuth(response.credential);
        if (!cancelled) onSuccess(isNewUser);
      } catch (err) {
        if (!cancelled) onError(err instanceof Error ? err.message : "Connexion Google impossible");
      }
    }

    // Le script GSI est chargé en `async defer` dans index.html — peut ne pas être prêt au
    // premier rendu, on poll brièvement plutôt que de dépendre d'un événement `load` fiable.
    function tryInit(target: HTMLElement) {
      if (cancelled) return;
      if (!window.google) {
        setTimeout(() => tryInit(target), 100);
        return;
      }
      // Largeur du conteneur (et non 320 figé) pour que le bouton s'aligne sur le champ email.
      const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(target.clientWidth)));
      window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: handleCredential });
      // Le bouton est un iframe imposé par Google : seuls ces réglages sont personnalisables.
      // "signin_with" = "Se connecter avec Google" (le script est chargé avec hl=fr).
      window.google.accounts.id.renderButton(target, {
        theme: "outline",
        size: "large",
        width,
        text: "signin_with",
        shape: "rectangular",
        logo_alignment: "center",
      });
    }
    tryInit(el);

    return () => {
      cancelled = true;
    };
  }, [onSuccess, onError]);

  return <div ref={ref} className="w-full" />;
}
