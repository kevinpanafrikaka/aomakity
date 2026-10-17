import SectionHeading from "./SectionHeading";

import armp from "../assets/sources/armp.png";
import business224 from "../assets/sources/224business.png";
import jaoguinee from "../assets/sources/jaoguinee.webp";
import oboulot from "../assets/sources/oboulot.png";

const SOURCES = [
  { name: "ARMP Guinée", logo: armp },
  { name: "224 Business", logo: business224 },
  { name: "JAO Guinée", logo: jaoguinee },
  { name: "O'boulot", logo: oboulot },
];

export default function Sources() {
  return (
    <section className="px-6 lg:px-10 2xl:px-14 py-16 md:py-24">
      <div className="mx-auto max-w-[1600px]">
        <SectionHeading
          badge="Sources de données"
          pre="Des sources"
          highlight="officielles"
          post="vérifiées"
          tone="lime"
          align="left"
        />
        <p className="mt-5 max-w-2xl text-ink-soft">
          On ne réinvente pas la roue : AOMakity s'appuie sur les vraies plateformes déjà
          utilisées par les acheteurs publics et privés en Guinée, et centralise leurs
          annonces automatiquement.
        </p>

        <div className="mt-10 flex flex-wrap items-center gap-x-16 gap-y-8">
          {SOURCES.map((source) => (
            <img key={source.name} src={source.logo} alt={source.name} className="h-10 w-auto md:h-12" />
          ))}
        </div>
      </div>
    </section>
  );
}
