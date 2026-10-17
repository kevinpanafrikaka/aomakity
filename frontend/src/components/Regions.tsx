import regionsVideo from "../assets/guinea-regions-map.mp4";
import SectionHeading from "./SectionHeading";
import Reveal from "./Reveal";

// Les 8 régions administratives de Guinée (même liste que enrichment/src/ai-gateway-client.ts
// et tenders/src/taxonomy.ts). Vidéo fournie par Kevin le 27/09/2026 (carte animée,
// création originale). Positions (%) relevées en analysant les images de la vidéo native
// (640x360, ratio 16/9) et recoupées avec la géographie réelle des régions administratives
// — Boké au nord-ouest, Conakry à la pointe côtière sud-ouest, Kankan au nord-est (la plus
// grande région), Nzérékoré au sud-est (région forestière), etc. Le conteneur vidéo est
// forcé au même ratio 16/9 que la source (aspect-video) pour que ces positions restent
// exactes quelle que soit la largeur — un object-cover sur un ratio différent aurait rogné
// la carte et décalé les étiquettes.
const REGIONS = [
  { name: "Boké", top: "18%", left: "31%" },
  { name: "Labé", top: "15%", left: "45%" },
  { name: "Kindia", top: "42%", left: "28%" },
  { name: "Mamou", top: "36%", left: "48%" },
  { name: "Conakry", top: "54%", left: "27%" },
  { name: "Faranah", top: "40%", left: "59%" },
  { name: "Kankan", top: "28%", left: "77%" },
  { name: "Nzérékoré", top: "69%", left: "77%" },
];

// Disposition en 2 colonnes (texte à gauche, vidéo à droite) — décision du 27/09/2026,
// même logique que AboutUs (grille 12 colonnes, contenu vs média).
export default function Regions() {
  return (
    <section id="regions" className="px-6 lg:px-10 2xl:px-14 py-16 md:py-24">
      <div className="mx-auto max-w-[1600px]">
        <div className="grid items-center gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <SectionHeading
              badge="Couverture nationale"
              pre="8 régions, tout le"
              highlight="territoire"
              tone="lime-2"
              align="left"
            />
            <p className="mt-6 text-ink-soft">
              De Conakry aux hauts plateaux du Fouta Djallon jusqu'à la forêt de
              Nzérékoré, AOMakity couvre les 8 régions administratives du pays. Où que soit
              ton entreprise, tu ne rates aucune opportunité locale.
            </p>
          </div>

          <div className="md:col-span-7">
            <Reveal>
              <div className="relative aspect-video w-full overflow-hidden rounded">
                <video src={regionsVideo} autoPlay loop muted playsInline className="h-full w-full object-cover" />

                {REGIONS.map((region) => (
                  <span
                    key={region.name}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded bg-black/50 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm md:text-sm"
                    style={{ top: region.top, left: region.left }}
                  >
                    {region.name}
                  </span>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
