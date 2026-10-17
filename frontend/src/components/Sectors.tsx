import SectionHeading from "./SectionHeading";

import btp from "../assets/sectors/btp.webp";
import fournitures from "../assets/sectors/fournitures.webp";
import services from "../assets/sectors/services.webp";
import sante from "../assets/sectors/sante.webp";
import education from "../assets/sectors/education.webp";
import agriculture from "../assets/sectors/agriculture.webp";
import energie from "../assets/sectors/energie.webp";
import transport from "../assets/sectors/transport.webp";
import telecoms from "../assets/sectors/telecoms.webp";
import finance from "../assets/sectors/finance.webp";
import administration from "../assets/sectors/administration.webp";
import ong from "../assets/sectors/ong.webp";
import autre from "../assets/sectors/autre.webp";

// Les 13 secteurs réels de la taxonomie IA (voir enrichment/src/ai-gateway-client.ts,
// même liste dupliquée côté tenders/src/taxonomy.ts pour l'API publique). Chaque teinte est
// une variation de notre palette (lime/vert foncé), pas une couleur arbitraire par photo —
// garde la cohérence de marque même avec 13 photos différentes.
const SECTORS = [
  { name: "BTP & Construction", img: btp, tint: "rgba(38,54,42,0.75)" },
  { name: "Fournitures & Équipements", img: fournitures, tint: "rgba(22,33,26,0.75)" },
  { name: "Services & Conseil", img: services, tint: "rgba(85,101,79,0.75)" },
  { name: "Santé", img: sante, tint: "rgba(38,54,42,0.75)" },
  { name: "Éducation & Formation", img: education, tint: "rgba(22,33,26,0.75)" },
  { name: "Agriculture & Environnement", img: agriculture, tint: "rgba(85,101,79,0.75)" },
  { name: "Énergie & Mines", img: energie, tint: "rgba(38,54,42,0.75)" },
  { name: "Transport & Logistique", img: transport, tint: "rgba(22,33,26,0.75)" },
  { name: "Télécoms & Numérique", img: telecoms, tint: "rgba(85,101,79,0.75)" },
  { name: "Finance & Banque", img: finance, tint: "rgba(38,54,42,0.75)" },
  { name: "Administration publique & Gouvernance", img: administration, tint: "rgba(22,33,26,0.75)" },
  { name: "ONG & Coopération internationale", img: ong, tint: "rgba(85,101,79,0.75)" },
  { name: "Autre", img: autre, tint: "rgba(38,54,42,0.75)" },
];

function SectorCard({ sector }: { sector: (typeof SECTORS)[number] }) {
  return (
    <div className="relative flex h-[240px] w-[200px] shrink-0 flex-col justify-end overflow-hidden rounded p-4 md:h-[280px] md:w-[220px]">
      <img src={sector.img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0" style={{ backgroundColor: sector.tint, mixBlendMode: "multiply" }} />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-black/5" />
      <span className="relative text-sm font-semibold leading-snug text-white">{sector.name}</span>
    </div>
  );
}

export default function Sectors() {
  return (
    <section id="secteurs" className="bg-darker py-16 md:py-24">
      <div className="mx-auto max-w-[1600px] px-6 lg:px-10 2xl:px-14">
        <SectionHeading
          badge="Secteurs couverts"
          pre="Tous les secteurs, un seul"
          highlight="endroit"
          dark
          tone="lime-2"
          align="left"
        />
        <p className="mt-5 max-w-2xl text-left text-white/70">
          Du BTP à la santé, en passant par l'agriculture et la finance. Quel que soit ton
          domaine d'activité, AOMakity surveille les appels d'offres qui te concernent.
        </p>
      </div>

      {/* Défilement automatique continu — contenu dupliqué pour boucler sans coupure, pause
          au survol/focus, désactivé sous prefers-reduced-motion (voir index.css). */}
      <div className="mt-14 overflow-hidden">
        <div className="animate-marquee flex w-max gap-4 px-6">
          {SECTORS.map((sector) => (
            <SectorCard key={sector.name} sector={sector} />
          ))}
          {SECTORS.map((sector) => (
            <SectorCard key={`${sector.name}-dup`} sector={sector} />
          ))}
        </div>
      </div>
    </section>
  );
}
