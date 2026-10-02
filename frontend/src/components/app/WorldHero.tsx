import { Building2, Globe, Rss, Store } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { HERO_SECTION, HeroTiles } from "./HeroParts";
import { cardTitle } from "../../lib/greeting-cards";
import type { WorldData } from "../../lib/useWorldData";

// Carte d'en-tête d'AOMakity World (02/10/2026, sur le modèle de la carte « Appels d'offres »), la même sur l'accueil et sur Sources, Émetteurs et Entreprises :
// ligne de contexte, titre (salutation sur l'accueil, nom de la section ailleurs), phrase vivante, trois pastilles cliquables dont celle de la section ouverte est surlignée.
export type HeroView = "accueil" | "sources" | "acheteurs" | "entreprises";

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function sentence(view: HeroView, data: WorldData, seed: number): string {
  const { sources, buyers, firms, openTotal } = data;
  if (view === "entreprises") {
    if (!firms) return "Chargement de l'annuaire…";
    const repeat = firms.filter((f) => f.awards_count > 1).length;
    return `${plural(firms.length, "entreprise", "entreprises")} ayant remporté un marché public, dont ${repeat} plusieurs fois. D'après les avis d'attribution publiés — chaque fiche est vérifiée avant d'apparaître ici.`;
  }
  if (!sources || !buyers) return "Chargement de l'annuaire…";
  if (view === "sources") {
    const live = sources.filter((s) => s.tender_count > 0).length;
    return `${plural(sources.length, "source", "sources")} suivies par AOMakity, dont ${live} avec des appels d'offres en cours. Touche-en une pour voir ce qu'elle publie.`;
  }
  if (view === "acheteurs") {
    const live = buyers.filter((b) => b.open_count > 0).length;
    return `${plural(buyers.length, "émetteur", "émetteurs")}, dont ${live} avec des appels d'offres en cours. Touche-en un pour voir ses avis et ses contacts.`;
  }
  const open = openTotal ?? buyers.reduce((n, b) => n + b.open_count, 0);
  const o = `${plural(open, "appel d'offres en cours", "appels d'offres en cours")}`;
  const s = plural(sources.length, "source", "sources");
  const b = plural(buyers.length, "émetteur", "émetteurs");
  const f = firms ? plural(firms.length, "entreprise", "entreprises") : "des entreprises";
  const variants = [
    `Qui publie, qui lance, qui remporte : ${s}, ${b} et ${f} à portée de main.`,
    `${o}, publiés par ${s} et lancés par ${b}. Explore le marché guinéen.`,
    `Le marché guinéen en un seul endroit : ${s}, ${b} et ${f} qui remportent.`,
    `Découvre qui se cache derrière chaque appel d'offres : ${b}, ${s}.`,
  ];
  return variants[seed % variants.length]!;
}

export default function WorldHero({ view = "accueil", data, firstName }: { view?: HeroView; data: WorldData; firstName: string | null }) {
  const navigate = useNavigate();
  const now = new Date();
  const seed = now.getFullYear() * 400 + now.getMonth() * 31 + now.getDate();
  return (
    <section className={`${HERO_SECTION} relative mb-4 overflow-hidden`}>
      <svg aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 text-lime/40 sm:-right-12 sm:-top-28 sm:h-72 sm:w-72" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="1.2">
        <circle cx="100" cy="100" r="95" />
        <circle cx="100" cy="100" r="70" />
        <circle cx="100" cy="100" r="45" />
        <ellipse cx="100" cy="100" rx="95" ry="38" />
        <ellipse cx="100" cy="100" rx="38" ry="95" />
      </svg>
      <div className="relative px-4 pb-3 pt-4 sm:px-5">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft">
          <Globe className="h-4 w-4 text-lime" aria-hidden="true" />
          <a href="/app/monde">AOMakity World</a>
        </p>
        <h1 className="mt-1 font-head text-[28px] font-bold leading-tight text-ink">{cardTitle(firstName, now.getHours(), now)}</h1>
        <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">{sentence(view, data, seed)}</p>
      </div>
      <div className="relative px-4 pb-4 sm:px-5">
        <HeroTiles
          tiles={[
            { key: "sources", icon: Rss, value: data.sources?.length, label: "sources qui publient", short: "sources", active: view === "sources" || view === "accueil", urgent: false, onClick: () => navigate("/app/monde/sources") },
            { key: "buyers", icon: Building2, value: data.buyers?.length, label: "émetteurs", short: "émetteurs", active: view === "acheteurs", urgent: false, onClick: () => navigate("/app/monde/acheteurs") },
            { key: "firms", icon: Store, value: data.firms?.length, label: "entreprises", short: "entreprises", active: view === "entreprises", urgent: false, onClick: () => navigate("/app/monde/entreprises") },
          ]}
        />
      </div>
    </section>
  );
}
