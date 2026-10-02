import { Building2, Globe, Rss, Store } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { HERO_SECTION, HeroTiles } from "./HeroParts";
import { cardTitle } from "../../lib/greeting-cards";
import type { WorldData } from "../../lib/useWorldData";

// Carte d'accueil d'AOMakity World (02/10/2026, troisième version, sur le modèle de la carte « Appels d'offres ») : ligne de contexte
// (globe + date), salutation en gras, phrase vivante, trois pastilles cliquables (Sources, Émetteurs, Entreprises) ; le dessin du globe reste en filigrane.
function sentence(data: WorldData, seed: number): string {
  const { sources, buyers } = data;
  if (!sources || !buyers) return "Chargement de l'annuaire…";
  const open = buyers.reduce((n, b) => n + b.open_count, 0);
  const s = `${sources.length} sources`;
  const b = `${buyers.length} émetteurs`;
  const o = `${open} appel${open > 1 ? "s" : ""} d'offres ouvert${open > 1 ? "s" : ""}`;
  const variants = [
    `Qui publie, qui lance, qui remporte : ${s} et ${b} à portée de main.`,
    `${o} chez ${b}, publiés par ${s}. Explore le marché guinéen.`,
    `Le marché guinéen en un seul endroit : ${s}, ${b} et bientôt les entreprises qui remportent.`,
    `Découvre qui se cache derrière chaque appel d'offres : ${b}, ${s}.`,
  ];
  return variants[seed % variants.length]!;
}

export default function WorldHero({ data, firstName }: { data: WorldData; firstName: string | null }) {
  const navigate = useNavigate();
  const now = new Date();
  const seed = now.getFullYear() * 400 + now.getMonth() * 31 + now.getDate();
  return (
    <section className={`${HERO_SECTION} relative mb-4 overflow-hidden`}>
      <svg aria-hidden="true" className="pointer-events-none absolute -right-14 -top-14 h-60 w-60 text-lime/50 sm:-right-8 sm:-top-12 sm:h-80 sm:w-80" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="1.2">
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
        <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">{sentence(data, seed)}</p>
      </div>
      <div className="relative px-4 pb-4 sm:px-5">
        <HeroTiles
          tiles={[
            { key: "sources", icon: Rss, value: data.sources?.length, label: "sources qui publient", short: "sources", active: false, urgent: false, onClick: () => navigate("/app/monde/sources") },
            { key: "buyers", icon: Building2, value: data.buyers?.length, label: "émetteurs", short: "émetteurs", active: false, urgent: false, onClick: () => navigate("/app/monde/acheteurs") },
            { key: "firms", icon: Store, value: undefined, label: "entreprises (bientôt)", short: "entreprises", active: false, urgent: false, onClick: () => navigate("/app/monde/entreprises") },
          ]}
        />
      </div>
    </section>
  );
}
