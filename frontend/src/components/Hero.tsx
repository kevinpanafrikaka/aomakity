import { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import heroConakry from "../assets/hero-conakry.webp";
import Button from "./Button";
import { useSignedIn } from "../hooks/useSignedIn";
import AnimatedStat from "./AnimatedStat";
import { fetchTenderCount, fetchSectorCount, fetchSourceCount } from "../lib/api";

// "1h" est un fait de configuration (fréquence du cron du collecteur), pas une donnée en base : reste en dur.
// Le nombre de sources vient de l'API (avant : « 4 » écrit en dur, alors qu'il y en a plus de 20).
const FREQUENCY_STAT = { value: "1h", label: "fréquence de mise à jour" };

export default function Hero() {
  const signedIn = useSignedIn();
  // Nombre d'AO et de secteurs branchés en direct sur l'API (27/09/2026) — tant que non
  // chargés, on affiche un texte statique (pas de <AnimatedStat>) pour éviter un compteur
  // qui repart de zéro une fois la vraie valeur arrivée.
  const [tenderCount, setTenderCount] = useState<number | null>(null);
  const [sectorCount, setSectorCount] = useState<number | null>(null);
  const [sourceCount, setSourceCount] = useState<number | null>(null);

  useEffect(() => {
    fetchTenderCount()
      .then(setTenderCount)
      .catch(() => {});
    fetchSectorCount()
      .then(setSectorCount)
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

      <div className="relative mx-auto flex max-w-6xl flex-col px-5 pb-8 pt-14 sm:px-6 md:pb-10 md:pt-24">
        <div className="max-w-2xl">
          <p className="mb-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.16em] text-white/85">
            <span aria-hidden="true" className="h-px w-8 bg-lime-2" />
            La veille des marchés en Guinée
          </p>
          <h1 id="landing-title" className="font-head text-[clamp(2.5rem,5.5vw,4.5rem)] font-bold leading-[1.08] tracking-[-0.035em] text-white [text-wrap:balance]">
            Ton prochain <span className="italic text-lime-2">appel d'offres</span> commence ici.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-white/85 md:text-xl">
            Les appels d'offres en Guinée, réunis au même endroit.
            Repère les opportunités pour ton activité et garde une longueur d'avance.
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
          <p className="mt-5 flex items-center gap-2 text-sm text-white/80">
            <Check size={16} className="shrink-0 text-lime-2" aria-hidden="true" />
            Inscription gratuite · Aucune carte bancaire requise
          </p>
        </div>

        <div className="mt-12 grid grid-cols-2 gap-x-6 gap-y-7 border-t border-white/25 pt-7 md:mt-16 md:grid-cols-4 md:gap-8">
          <div>
            <div className="font-head text-3xl font-bold text-lime">
              {tenderCount !== null ? <AnimatedStat value={`${tenderCount}`} /> : "—"}
            </div>
            <div className="mt-1 text-sm text-white/70">appels d'offres suivis</div>
          </div>

          <div>
            <div className="font-head text-3xl font-bold text-lime">
              {sourceCount !== null ? <AnimatedStat value={`${sourceCount}`} /> : "—"}
            </div>
            <div className="mt-1 text-sm text-white/70">sources centralisées</div>
          </div>

          <div>
            <div className="font-head text-3xl font-bold text-lime">
              {sectorCount !== null ? <AnimatedStat value={`${sectorCount}`} /> : "—"}
            </div>
            <div className="mt-1 text-sm text-white/70">secteurs d'activité couverts</div>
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
