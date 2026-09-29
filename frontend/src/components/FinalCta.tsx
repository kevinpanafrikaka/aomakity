import Button from "./Button";
import { useSignedIn } from "../hooks/useSignedIn";

export default function FinalCta() {
  const signedIn = useSignedIn();
  return (
    <section className="bg-[#f7f9f5] px-6 py-24 text-center">
      <div className="mx-auto max-w-4xl">
        <h2 className="font-head text-3xl font-bold text-ink md:text-4xl">
          Prêt à ne plus rater un appel d'offres ?
        </h2>
        <p className="mt-4 text-ink-soft">Inscription gratuite, aucune carte bancaire requise.</p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-6">
          <Button href={signedIn ? "/app" : "/inscription"}>{signedIn ? "Ouvrir mon espace" : "Commencer gratuitement"}</Button>
          <a href="#tarifs" className="text-[15px] font-semibold text-ink-soft underline underline-offset-4 hover:text-ink">
            Voir les tarifs
          </a>
        </div>
      </div>
    </section>
  );
}
