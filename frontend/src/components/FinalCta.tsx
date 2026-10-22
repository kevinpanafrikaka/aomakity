import Button from "./Button";
import { ArrowRight } from "./icons/ControlIcons";
import { useSignedIn } from "../hooks/useSignedIn";

export default function FinalCta() {
  const signedIn = useSignedIn();
  return (
    <section className="bg-surface px-5 py-16 sm:px-6 lg:px-10 2xl:px-14 md:py-24">
      <div className="mx-auto grid max-w-[1600px] gap-8 border-l-4 border-lime pl-6 md:grid-cols-[1fr_auto] md:items-center md:gap-12 md:pl-10">
        <div>
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.16em] text-lime-deep">À toi de saisir les opportunités</p>
          <h2 className="max-w-2xl font-head text-3xl font-bold leading-tight text-ink [text-wrap:balance] md:text-4xl">
            Fais de la veille un avantage pour ton entreprise.
          </h2>
          <p className="mt-4 text-lg text-ink-soft">Inscription gratuite, aucune carte bancaire requise.</p>
        </div>

        <div className="flex flex-col items-start gap-5 md:items-center">
          <Button href={signedIn ? "/app" : "/inscription"} className="w-full gap-3 sm:w-auto">
            {signedIn ? "Ouvrir mon espace" : "Commencer gratuitement"}
            <ArrowRight size={18} aria-hidden="true" />
          </Button>
          <a href="#tarifs" className="text-[15px] font-semibold text-ink-soft underline underline-offset-4 hover:text-ink">
            Voir les tarifs
          </a>
        </div>
      </div>
    </section>
  );
}
