import { useEffect, useRef } from "react";
import { googleAuth } from "../lib/api";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string;

// Le script Google Identity Services (index.html) attache `window.google` de façon globale
// — pas de types officiels pour ce script chargé hors npm, on ne déclare que ce qu'on utilise.
interface GoogleIdCredentialResponse {
  credential: string;
}
interface GoogleAccountsId {
  initialize(config: { client_id: string; callback: (response: GoogleIdCredentialResponse) => void }): void;
  renderButton(parent: HTMLElement, options: { theme: string; size: string; width: number; text: string }): void;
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
      window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: handleCredential });
      // Largeur mesurée sur le conteneur plutôt que codée en dur (320px) : ce <div> est un
      // bloc sans classe de largeur propre, donc il occupe déjà toute la largeur disponible
      // au montage (avant que GSI n'y injecte son iframe) — le bouton s'aligne ainsi
      // exactement sur le champ email et le bouton "Continuer" en dessous, quel que soit
      // le viewport (renderButton n'accepte qu'une largeur en pixels, pas "100%").
      const width = Math.round(target.getBoundingClientRect().width) || 320;
      window.google.accounts.id.renderButton(target, { theme: "outline", size: "large", width, text: "continue_with" });
    }
    tryInit(el);

    return () => {
      cancelled = true;
    };
  }, [onSuccess, onError]);

  return <div ref={ref} />;
}
