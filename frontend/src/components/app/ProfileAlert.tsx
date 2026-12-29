import { useEffect, useState } from "react";
import { CircleAlert } from "lucide-react";
import { COMPANY_SAVED, fetchMyProfile, fetchOrganisation } from "../../lib/api";
import { organisationCompletion } from "../../lib/organisation";

// Bandeau rouge « profil incomplet » (29/12/2026, demande de Kevin) : en haut des deux espaces, sans bouton pour le
// fermer ; il disparaît seul quand le profil de l'organisation est complet.
export default function ProfileAlert() {
  const [missing, setMissing] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      Promise.all([fetchMyProfile(), fetchOrganisation()])
        .then(([me, { form, complete }]) => {
          // Jamais enregistrée : le nom en base est provisoire, il reste à saisir.
          if (!cancelled && me) setMissing(organisationCompletion(complete ? form : { ...form, name: "" }, Boolean(me.companyLogoUrl)).missing);
        })
        .catch(() => undefined);
    void load();
    window.addEventListener(COMPANY_SAVED, load);
    return () => {
      cancelled = true;
      window.removeEventListener(COMPANY_SAVED, load);
    };
  }, []);

  if (missing.length === 0) return null;
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(", ")} et ${missing[missing.length - 1]}`;
  return (
    <div role="status" className="mb-5 flex flex-col gap-3 rounded-xl bg-[#b3261e] p-4 text-[#ffffff] sm:flex-row sm:items-center">
      <CircleAlert className="hidden h-6 w-6 shrink-0 sm:block" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold">Ton profil est incomplet</p>
        <p className="mt-0.5 text-sm">Il manque : {list}.</p>
      </div>
      <a href="/app/organisation#completer" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-[#ffffff] px-4 text-sm font-bold text-[#b3261e] hover:bg-[#fbeceb]">
        Compléter
      </a>
    </div>
  );
}
