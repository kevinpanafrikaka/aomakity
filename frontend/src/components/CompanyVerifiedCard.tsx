import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import CompanyBadge from "./CompanyBadge";

// Prend la place de la carte de vérification dès que le code est bon (29/12/2026, accord de Kevin) : la personne
// reprend là où elle s'était arrêtée, sans chercher le bouton dans le menu.
export default function CompanyVerifiedCard({ issuer, gift }: { issuer: boolean; gift: string | null }) {
  const ref = useRef<HTMLElement>(null);

  // La carte des 3 étapes, plus haute, vient de disparaître : on garde celle-ci sous les yeux.
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  return (
    <section ref={ref} role="status" className="flex flex-col items-center rounded-2xl border border-line bg-white px-6 py-10 text-center shadow-[0_2px_24px_rgba(22,33,26,0.05)]">
      <CompanyBadge verified className="h-14 w-14" />
      <h2 className="mt-5 font-head text-2xl font-bold leading-tight text-balance text-ink">Ton entreprise est vérifiée</h2>
      {gift && (
        <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
          {gift}{" "}
          <Link to={issuer ? "/app/emetteur/solde" : "/app/solde"} className="font-semibold text-ink underline underline-offset-2">
            Voir mon solde
          </Link>
        </p>
      )}
      <Link
        to={issuer ? "/app/emetteur" : "/app"}
        className="mt-7 inline-flex min-h-12 w-full max-w-[360px] items-center justify-center rounded-md bg-lime px-6 text-[15px] font-semibold text-[#16211a] transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97]"
      >
        {issuer ? "Créer un AO" : "Voir les appels d'offres"}
      </Link>
    </section>
  );
}
