import { useEffect, useRef, useState } from "react";
import { Gift, X } from "lucide-react";
import { activateLaunchTrial, fetchLaunchTrial, type LaunchTrialInfo } from "../../lib/api";

// Offre de lancement (décision de Kevin du 23/12/2026) : un mois Entreprise offert, sans code, aux organisations
// inscrites du 12/01 au 07/02/2027. Ce bandeau (fil d'accueil) :
// - active l'essai TOUT SEUL dès que le compte y a droit (email vérifié + entreprise vérifiée), sans clic :
//   c'est le « automatique » voulu par Kevin ;
// - invite à faire vérifier l'entreprise tant qu'elle ne l'est pas (le domaine vérifié sert au contrôle « une fois par
//   organisation ») ;
// - confirme l'essai actif (masquable) ; ne montre rien dans les autres cas (hors période, déjà abonné, déjà utilisé).

const DISMISS_KEY = "makony:launch-trial-dismissed";

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
}

export default function LaunchTrialBanner({ onActivated }: { onActivated?: () => void }) {
  const [info, setInfo] = useState<LaunchTrialInfo | null>(null);
  const [justActivated, setJustActivated] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const current = await fetchLaunchTrial();
        if (current.status !== "eligible") {
          setInfo(current);
          return;
        }
        const activated = await activateLaunchTrial();
        setInfo(activated);
        setJustActivated(true);
        onActivated?.();
      } catch {
        // Offre indisponible (réseau, service) : on n'affiche rien, l'essai sera proposé à la prochaine visite.
      }
    })();
  }, [onActivated]);

  if (!info) return null;

  const close = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // stockage indisponible : le bandeau revient à la prochaine visite
    }
  };

  let title: string;
  let text: string;
  let action: { href: string; label: string } | null = null;
  if (info.status === "active" && info.trialEndsAt) {
    if (dismissed && !justActivated) return null;
    title = justActivated ? "Ton mois Nimba offert commence maintenant" : "Ton mois Nimba offert est en cours";
    text = `Alertes instantanées, secteurs et régions illimités, et export CSV, jusqu'au ${longDate(info.trialEndsAt)}.`;
    action = { href: "/app/alertes", label: "Régler mes alertes" };
  } else if (info.status === "needs_organisation") {
    title = `${info.days} jours du forfait Nimba offerts`;
    text = `Offre de lancement${info.endsOn ? ` jusqu'au ${longDate(`${info.endsOn}T00:00:00Z`)}` : ""} : fais vérifier ton entreprise (son site web et une adresse email sur ce site) et ton mois Nimba démarre tout seul.`;
    action = { href: "/app/organisation#verification", label: "Vérifier mon entreprise" };
  } else {
    // needs_email : anciens comptes créés avant la vérification par code (29/09/2026), sans écran pour la faire ;
    // rien à leur proposer ici.
    return null;
  }

  const closable = info.status === "active";
  return (
    <div className="relative mb-4 overflow-hidden rounded-xl bg-darker p-4 pr-12 text-white">
      <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-lime/20 blur-2xl" aria-hidden="true" />
      <p className="relative flex items-center gap-2 font-head text-base font-bold">
        <Gift className="h-5 w-5 text-lime" aria-hidden="true" />
        {title}
      </p>
      <p className="relative mt-1 text-sm text-white/75">{text}</p>
      {action && (
        <a href={action.href} className="relative mt-3 inline-flex min-h-11 items-center rounded-lg bg-lime px-4 text-sm font-bold text-darker hover:opacity-90">
          {action.label}
        </a>
      )}
      {closable && (
        <button
          type="button"
          onClick={close}
          aria-label="Masquer"
          className="absolute right-2 top-2 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
