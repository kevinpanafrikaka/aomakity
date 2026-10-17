import SectionHeading from "./SectionHeading";
import Reveal from "./Reveal";

import step1 from "../assets/how-it-works/step1.webp";
import step2 from "../assets/how-it-works/step2.webp";
import step3 from "../assets/how-it-works/step3.webp";

const STEPS = [
  {
    number: "1",
    title: "Inscris-toi",
    description: "Juste un email et un mot de passe, 30 secondes, aucun champ inutile.",
    img: step1,
  },
  {
    number: "2",
    title: "Choisis tes secteurs et régions",
    description: "Dis-nous ce qui t'intéresse : BTP, Santé, Énergie... et où.",
    img: step2,
  },
  {
    number: "3",
    title: "Reçois tes alertes",
    description: "Un nouvel appel d'offres qui te correspond ? Tu le sais en premier, par email.",
    img: step3,
  },
];

export default function HowItWorks() {
  return (
    <section id="comment-ca-marche" className="bg-darker px-5 py-16 sm:px-6 lg:px-10 2xl:px-14 md:py-24">
      <div className="mx-auto max-w-[1600px]">
        <SectionHeading badge="Le processus" pre="Comment ça" highlight="marche" dark tone="lime" align="left" />

        <div className="mt-14 grid gap-8 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <Reveal key={step.number} delayMs={i * 100} className="overflow-hidden rounded-lg border border-white/15 bg-white/5 p-4 md:p-5">
              <div className="aspect-[16/10] w-full overflow-hidden rounded">
                <img src={step.img} alt="" loading="lazy" className="h-full w-full object-cover" />
              </div>

              <div className="mt-5 flex h-10 w-10 items-center justify-center rounded bg-lime text-sm font-bold text-ink">
                {step.number}
              </div>
              <h3 className="font-head mt-4 text-xl font-bold text-white">{step.title}</h3>
              <p className="mt-2 leading-relaxed text-white/80">{step.description}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
