import { useEffect, useState } from "react";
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
    <section className="relative overflow-hidden">
      <img
        src={heroConakry}
        alt=""
        fetchPriority="high"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, rgba(13,19,14,0.65) 0%, rgba(13,19,14,0.3) 42%, rgba(13,19,14,0.1) 100%), linear-gradient(180deg, rgba(13,19,14,0.05) 0%, rgba(13,19,14,0.1) 55%, rgba(10,15,11,0.85) 100%)",
        }}
      />

      <div className="relative mx-auto flex max-w-6xl flex-col px-6 pb-12 pt-24 md:pb-16 md:pt-32">
        <div className="max-w-xl">
          <h1 className="font-head text-4xl font-bold leading-tight text-white md:text-5xl">
            Ne rate plus jamais un <span className="italic text-lime">appel d'offres</span> en Guinée
          </h1>
          <p className="mt-5 text-lg text-white/80">
            AOMakity centralise les appels d'offres publics de plusieurs sources et t'alerte
            dès qu'une opportunité correspond à ton activité.
          </p>

          {/* Mobile : empilés, même largeur et même hauteur (avant, le texte plus long du 2e bouton
              les rendait inégaux). À partir de sm : côte à côte, largeur naturelle. */}
          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
            <Button href={signedIn ? "/app" : "/inscription"} className="w-full text-center sm:w-auto">
              {signedIn ? "Ouvrir mon espace" : "Commencer gratuitement"}
            </Button>
            <Button href="#comment-ca-marche" variant="secondary" className="w-full text-center sm:w-auto">
              Voir comment ça marche →
            </Button>
          </div>
        </div>

        <div className="mt-16 grid grid-cols-2 gap-8 border-t border-white/20 pt-8 md:grid-cols-4">
          <div>
            <div className="font-head text-3xl font-bold text-lime">
              {tenderCount !== null ? <AnimatedStat value={`${tenderCount}+`} /> : "—"}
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
              {sectorCount !== null ? <AnimatedStat value={`${sectorCount}`} /> : "13"}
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
