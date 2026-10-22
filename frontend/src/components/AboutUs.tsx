import { FileSearch } from "lucide-react";
import { BellIcon, GlobeIcon, TrophyIcon, RadarIcon, RocketIcon } from "./icons/NavIcons";

// Ce que contient l'application aujourd'hui (20/10/2026) : remplace trois phrases d'intention (« notre mission est de
// développer… », « couverture complète », « en temps réel ») qui ne correspondaient plus à ce qui existe.
const FEATURES = [
  { icon: FileSearch, title: "Appels d'offres", text: "Résumé IA, date limite et document d'origine sur chaque avis." },
  { icon: BellIcon, title: "Alertes", text: "Rapport quotidien par email, alertes instantanées et notifications sur ton téléphone." },
  { icon: GlobeIcon, title: "AOM World", text: "Les sources, les émetteurs et l'annuaire des entreprises." },
  { icon: TrophyIcon, title: "AOM Awards", text: "Qui a remporté quel marché, et à quel prix (forfait Entreprise)." },
  { icon: RadarIcon, title: "AOM Radar", text: "Les marchés prévus dans les plans de passation officiels." },
  { icon: RocketIcon, title: "AOM Projets", text: "Les projets financés par les bailleurs en Guinée." },
];

// Disposition reprise du site de référence (Efficience Globale, section "Une conviction, un
// cabinet") — capture fournie par Kevin le 27/09/2026 : badge + titre + intro à gauche,
// séparateur vertical, les points à icône à droite.
export default function AboutUs() {
  return (
    <section className="mx-auto max-w-[1600px] px-5 py-16 sm:px-6 lg:px-10 2xl:px-14 md:py-24">
      <div className="grid gap-10 md:grid-cols-12 md:gap-0">
        <div className="md:col-span-5 md:border-r md:border-line md:pr-10">
          <span className="inline-block rounded border border-line bg-surface px-3 py-1 text-xs font-bold uppercase tracking-wide text-lime-deep">
            La plateforme
          </span>

          <h2 className="font-head mt-4 text-3xl font-bold leading-tight text-ink md:text-4xl">
            Toute ta veille <span className="italic text-lime-deep">au même endroit</span>
          </h2>

          <p className="mt-5 text-lg leading-relaxed text-ink-soft">
            AOMakity collecte chaque heure les avis publiés en Guinée, les résume et te prévient quand un marché correspond à ton activité.
          </p>
        </div>

        <div className="grid gap-x-8 gap-y-7 sm:grid-cols-2 md:col-span-7 md:pl-10">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-line bg-surface">
                <f.icon className="h-5 w-5 text-lime-deep" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-semibold text-ink">{f.title}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
