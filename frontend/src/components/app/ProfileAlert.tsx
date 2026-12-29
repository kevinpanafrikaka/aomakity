import { useEffect, useState } from "react";
import { CircleAlert } from "lucide-react";
import { COMPANY_SAVED, fetchOrganisation } from "../../lib/api";

// Bandeau rouge « compte à vérifier » (29/12/2026, demande de Kevin) : une seule ligne en haut des deux espaces, sans
// détail de ce qui manque ni bouton pour le fermer ; il disparaît seul quand l'entreprise est vérifiée.
export default function ProfileAlert() {
  const [unverified, setUnverified] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetchOrganisation()
        .then(({ verification }) => {
          if (!cancelled) setUnverified(!verification.verified);
        })
        .catch(() => undefined);
    void load();
    window.addEventListener(COMPANY_SAVED, load);
    return () => {
      cancelled = true;
      window.removeEventListener(COMPANY_SAVED, load);
    };
  }, []);

  if (!unverified) return null;
  return (
    <div role="status" className="mb-5 flex min-h-11 items-center gap-2.5 rounded-lg bg-[#b3261e] pl-3.5 pr-1.5 text-[#ffffff]">
      <CircleAlert className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 truncate text-sm font-semibold">Ton compte doit être vérifié</p>
      <a href="/app/organisation#verification" className="inline-flex min-h-11 shrink-0 items-center px-2.5 text-sm font-bold underline underline-offset-2">
        Vérifier
      </a>
    </div>
  );
}
