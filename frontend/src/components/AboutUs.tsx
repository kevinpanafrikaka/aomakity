import { FileSearch, Bell, TrendingUp } from "lucide-react";

const POINTS = [
  {
    icon: FileSearch,
    text: (
      <>
        AOMakity se distingue par sa <span className="font-semibold text-lime-deep">couverture complète</span> des
        appels d'offres publics, centralisés depuis plusieurs sources officielles en Guinée.
      </>
    ),
  },
  {
    icon: Bell,
    text: (
      <>
        Notre mission est de développer un système d'
        <span className="font-semibold text-lime-deep">alertes automatiques</span> qui s'adapte précisément à ton
        secteur d'activité et à ta région.
      </>
    ),
  },
  {
    icon: TrendingUp,
    text: (
      <>
        Notre ambition est de créer un <span className="font-semibold text-lime-deep">accès équitable</span> aux
        marchés publics, quelle que soit la taille de ton entreprise.
      </>
    ),
  },
];

// Disposition reprise du site de référence (Efficience Globale, section "Une conviction, un
// cabinet") — capture fournie par Kevin le 27/09/2026 : badge + titre + intro à gauche,
// séparateur vertical, 3 points à icône à droite.
export default function AboutUs() {
  return (
    <section className="mx-auto max-w-[1600px] px-5 py-16 sm:px-6 lg:px-10 2xl:px-14 md:py-24">
      <div className="grid gap-10 md:grid-cols-12 md:gap-0">
        <div className="md:col-span-5 md:border-r md:border-line md:pr-10">
          <span className="inline-block rounded border border-line bg-surface px-3 py-1 text-xs font-bold uppercase tracking-wide text-lime-deep">
            Qui sommes-nous
          </span>

          <h2 className="font-head mt-4 text-3xl font-bold leading-tight text-ink md:text-4xl">
            Un <span className="italic text-lime-deep">constat</span>, une solution
          </h2>

          <p className="mt-5 text-lg leading-relaxed text-ink-soft">
            Fondée pour apporter des solutions concrètes et innovantes, AOMakity est ta
            plateforme de veille pour ne plus jamais rater un appel d'offres en Guinée. Elle
            t'alerte en temps réel afin d'optimiser ton temps et ton énergie.
          </p>
        </div>

        <div className="space-y-8 md:col-span-7 md:pl-10">
          {POINTS.map((point, i) => (
            <div key={i} className="flex gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-line bg-surface">
                <point.icon className="h-5 w-5 text-lime-deep" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <p className="text-base leading-relaxed text-ink-soft">{point.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
