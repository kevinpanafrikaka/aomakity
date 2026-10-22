import { useEffect, useState } from "react";
import { ArrowRight } from "./icons/ControlIcons";
import heroConakry from "../assets/hero-conakry.webp";
import Button from "./Button";
import { useSignedIn } from "../hooks/useSignedIn";
import AnimatedStat from "./AnimatedStat";
import { fetchCompanies, fetchTenderCount, fetchSourceCount } from "../lib/api";

// "1h" est un fait de configuration (fréquence du cron du collecteur), pas une donnée en base : reste en dur.
// Le nombre de sources vient de l'API (avant : « 4 » écrit en dur, alors qu'il y en a plus de 20).
// Le nombre de secteurs (13, chiffre peu parlant) est remplacé par celui des entreprises de l'annuaire (20/10/2026).
const FREQUENCY_STAT = { value: "1h", label: "fréquence de mise à jour" };

export default function Hero() {
  const signedIn = useSignedIn();
  // Nombre d'AO et de secteurs branchés en direct sur l'API (27/09/2026) — tant que non
  // chargés, on affiche un texte statique (pas de <AnimatedStat>) pour éviter un compteur
  // qui repart de zéro une fois la vraie valeur arrivée.
  const [tenderCount, setTenderCount] = useState<number | null>(null);
  const [companyCount, setCompanyCount] = useState<number | null>(null);
  const [sourceCount, setSourceCount] = useState<number | null>(null);

  useEffect(() => {
    fetchTenderCount()
      .then(setTenderCount)
      .catch(() => {});
    fetchCompanies({})
      .then((r) => setCompanyCount(r.counts.nationale + r.counts.internationale))
      .catch(() => {});
    fetchSourceCount()
      .then(setSourceCount)
      .catch(() => {});
  }, []);

  return (
    <section aria-labelledby="landing-title" className="relative overflow-hidden bg-dark">
      <img
        src={heroConakry}
        alt=""
        fetchPriority="high"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[65%_center] md:object-center"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, rgba(13,19,14,0.9) 0%, rgba(13,19,14,0.65) 48%, rgba(13,19,14,0.2) 100%), linear-gradient(0deg, rgba(13,19,14,0.9) 0%, transparent 55%)",
        }}
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/20 md:hidden" />

      <div className="relative mx-auto flex max-w-[1600px] flex-col px-5 pb-8 pt-14 sm:px-6 lg:px-10 2xl:px-14 md:pb-10 md:pt-24">
        <div className="max-w-2xl lg:max-w-3xl">
          <h1 id="landing-title" className="font-head text-[clamp(2.5rem,5.5vw,5rem)] font-bold leading-[1.08] tracking-[-0.035em] text-white [text-wrap:balance]">
            Ton prochain <span className="italic text-lime-2">appel d'offres</span> commence ici.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-white/85 md:text-xl">
            Tous les appels d'offres de Guinée, résumés par IA. Reçois ceux qui correspondent à ton activité.
          </p>

          {/* Mobile : empilés, même largeur et même hauteur (avant, le texte plus long du 2e bouton
              les rendait inégaux). À partir de sm : côte à côte, largeur naturelle. */}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button href={signedIn ? "/app" : "/inscription"} className="w-full gap-3 text-center sm:w-auto">
              {signedIn ? "Ouvrir mon espace" : "Commencer gratuitement"}
              <ArrowRight size={18} aria-hidden="true" />
            </Button>
            <Button href="#comment-ca-marche" variant="secondary" className="w-full text-center sm:w-auto">
              Comment ça marche
            </Button>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-2 gap-x-6 gap-y-7 border-t border-white/25 pt-7 md:mt-16 md:grid-cols-4 md:gap-8">
          <div>
            <div className="font-head text-3xl font-bold text-lime">
              {tenderCount !== null ? <AnimatedStat value={`${tenderCount}`} /> : "—"}
            </div>
            <div className="mt-1 text-sm text-white/70">appels d'offres en cours</div>
          </div>

          <div>
            <div className="font-head text-3xl font-bold text-lime">
              {sourceCount !== null ? <AnimatedStat value={`${sourceCount}`} /> : "—"}
            </div>
            <div className="mt-1 text-sm text-white/70">sources suivies</div>
          </div>

          <div>
            <div className="font-head text-3xl font-bold text-lime">
              {companyCount !== null ? <AnimatedStat value={`${companyCount}`} /> : "—"}
            </div>
            <div className="mt-1 text-sm text-white/70">entreprises référencées</div>
          </div>

          <div>
            <div className="font-head text-3xl font-bold text-lime">
              <AnimatedStat value={FREQUENCY_STAT.value} />
            </div>
            <div className="mt-1 text-sm text-white/70">{FREQUENCY_STAT.label}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
