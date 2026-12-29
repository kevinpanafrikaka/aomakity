import { Link } from "react-router-dom";
import CompanyBadge from "../components/CompanyBadge";
import { BTN, CARD } from "./ui";

// Créer un AO exige un compte vérifié (29/12/2026, décision de Kevin) : cet écran remplace l'accueil et le formulaire
// tant que l'entreprise ne l'est pas. Le serveur refuse aussi la création (issuer, `company_not_verified`).
export default function VerifyGate() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <section className={`${CARD} flex w-full max-w-[460px] flex-col items-center px-6 py-10 text-center sm:px-10`}>
        <CompanyBadge verified={false} className="h-14 w-14" />
        <h1 className="mt-5 font-head text-[26px] font-bold leading-tight text-balance text-ink">Vérifie ton compte pour créer un AO</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-balance text-ink-soft">Il te faut le site web de ton entreprise et une adresse email du même domaine.</p>
        <Link to="/app/emetteur/organisation#verification" className={`${BTN} mt-7 w-full`}>
          Vérifier mon compte
        </Link>
      </section>
    </div>
  );
}
