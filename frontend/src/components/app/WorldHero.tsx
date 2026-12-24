import { Building2, Globe, Rss, Store } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { HERO_SECTION, HeroTiles } from "./HeroParts";
import { cardTitle } from "../../lib/greeting-cards";
import type { WorldData } from "../../lib/useWorldData";

// Carte d'en-tête d'AOMakity World (02/10/2026, sur le modèle de la carte « Appels d'offres »), la même sur l'accueil et sur Sources, Émetteurs et Entreprises :
// ligne de contexte, titre (salutation sur l'accueil, nom de la section ailleurs), phrase vivante, trois pastilles cliquables dont celle de la section ouverte est surlignée.
export type HeroView = "accueil" | "sources" | "acheteurs" | "entreprises";

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

// Pour chaque onglet, plusieurs variantes qui tournent par jour (même graine que l'accueil), sur le modèle des
// phrases vivantes de la carte « Appels d'offres » (05/10/2026, demande de Kevin). Chacune met en avant une info
// différente — jamais celle déjà visible juste en dessous dans les tuiles ou les pastilles — à partir des
// données déjà chargées par useWorldData, sans appel supplémentaire.
function pick(variants: string[], seed: number): string {
  return variants[seed % variants.length]!;
}

function sourcesSentence(data: WorldData, seed: number): string {
  const sources = data.sources!;
  const live = sources.filter((s) => s.tender_count > 0).length;
  const followed = sources.filter((s) => s.following).length;
  const top = [...sources].sort((a, b) => b.tender_count - a.tender_count)[0];
  const variants = [
    `${plural(sources.length, "source", "sources")} suivies par AOMakity, dont ${live} avec des appels d'offres en cours. Touche-en une pour voir ce qu'elle publie.`,
  ];
  if (top && top.tender_count > 0) {
    variants.push(`${top.name} publie le plus d'appels d'offres en ce moment (${top.tender_count} en cours). Touche-en une pour voir ce qu'elle publie.`);
  }
  if (followed > 0) {
    variants.push(`Tu suis ${plural(followed, "source", "sources")} sur ${sources.length}. Touche-en une pour voir le reste.`);
  }
  return pick(variants, seed);
}

function acheteursSentence(data: WorldData, seed: number): string {
  const buyers = data.buyers!;
  const live = buyers.filter((b) => b.open_count > 0).length;
  const top = [...buyers].sort((a, b) => b.open_count - a.open_count)[0];
  const publics = buyers.filter((b) => b.kind === "public" && b.open_count > 0).length;
  const bailleurs = buyers.filter((b) => b.kind === "bailleur" && b.open_count > 0).length;
  const variants = [
    `${plural(buyers.length, "émetteur", "émetteurs")}, dont ${live} avec des appels d'offres en cours. Touche-en un pour voir ses avis et ses contacts.`,
  ];
  if (top && top.open_count > 0) {
    variants.push(`${top.name} lance le plus d'appels d'offres en ce moment (${top.open_count} en cours). Touche-en un pour voir ses avis et ses contacts.`);
  }
  if (publics > 0 && bailleurs > 0) {
    variants.push(`${plural(publics, "institution publique", "institutions publiques")} et ${plural(bailleurs, "bailleur de fonds", "bailleurs de fonds")} financent les marchés en cours.`);
  }
  return pick(variants, seed);
}

function entreprisesSentence(data: WorldData, seed: number): string {
  const firms = data.firms!;
  const companies = data.companies!;
  const internationale = firms.filter((f) => f.origin === "internationale").length;
  const nationale = firms.length - internationale;
  const variants = [
    `${plural(companies, "entreprise enregistrée", "entreprises enregistrées")}, dont ${firms.length} ${firms.length > 1 ? "ont" : "a"} remporté un marché public. Touche-en une pour voir sa fiche.`,
  ];
  if (internationale > 0) {
    variants.push(`${plural(internationale, "entreprise étrangère a déjà remporté", "entreprises étrangères ont déjà remporté")} un marché en Guinée. Touche-en une pour voir sa fiche.`);
  }
  if (nationale > 0 && internationale > 0) {
    variants.push(`${plural(nationale, "entreprise guinéenne", "entreprises guinéennes")} ont une fiche sur AOMakity, contre ${plural(internationale, "étrangère", "étrangères")}. Touche-en une pour voir laquelle.`);
  }
  return pick(variants, seed);
}

function sentence(view: HeroView, data: WorldData, seed: number): string {
  const { sources, buyers, firms, openTotal } = data;
  if (view === "entreprises") {
    if (!firms || data.companies === null) return "Chargement de l'annuaire…";
    // Onglet vierge (24/12/2026) : les données collectées sont masquées, aucune Page entreprise publiée pour l'instant.
    if (data.companies === 0) return "Bientôt, les entreprises créeront ici leur page : activités, références et contacts.";
    return entreprisesSentence(data, seed);
  }
  if (!sources || !buyers) return "Chargement de l'annuaire…";
  if (view === "sources") return sourcesSentence(data, seed);
  if (view === "acheteurs") return acheteursSentence(data, seed);
  const open = openTotal ?? buyers.reduce((n, b) => n + b.open_count, 0);
  const o = `${plural(open, "appel d'offres en cours", "appels d'offres en cours")}`;
  const s = plural(sources.length, "source", "sources");
  const b = plural(buyers.length, "émetteur", "émetteurs");
  const f = data.companies ? plural(data.companies, "entreprise", "entreprises") : "bientôt des entreprises";
  const variants = [
    `Qui publie, qui lance, qui remporte : ${s}, ${b} et ${f} à portée de main.`,
    `${o}, publiés par ${s} et lancés par ${b}. Explore le marché guinéen.`,
    `Le marché guinéen en un seul endroit : ${s}, ${b} et ${f} qui remportent.`,
    `Découvre qui se cache derrière chaque appel d'offres : ${b}, ${s}.`,
  ];
  return variants[seed % variants.length]!;
}

// Filtre par type (Émetteurs : Publics/Bailleurs/ONG/Privés ; Entreprises : Entreprises/Groupements/ONG/Publics),
// intégré à la carte d'en-tête (04/10/2026, demande de Kevin) plutôt que redessiné sur chaque liste — piloté depuis
// MondePage, qui seul connaît à la fois l'état choisi et les comptes par type des deux listes.
export interface WorldKindFilter {
  options: Array<{ value: string; label: string; count: number }>;
  active: string;
  onChange: (value: string) => void;
}

// Interrupteur à deux positions (04/10/2026) : pour un choix exclusif à deux options (Nationales/Internationales),
// une seule ligne fine plutôt qu'une grille de deux gros boutons — registre visuel délibérément plus discret que
// les tuiles de navigation du haut, pour qu'on comprenne au premier coup d'œil que ceci filtre, ça ne navigue pas.
function SegmentedFilter({ filter, label }: { filter: WorldKindFilter; label: string }) {
  return (
    <div className="flex rounded-full border border-line bg-white p-1" role="group" aria-label={label}>
      {filter.options.map(({ value, label: optLabel, count }) => {
        const active = filter.active === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => filter.onChange(value)}
            aria-pressed={active}
            className={`flex-1 cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold transition ${
              active ? "bg-lime text-darker" : "text-ink-soft hover:text-ink"
            }`}
          >
            {optLabel} <span className={active ? "text-darker/70" : "text-ink-soft"}>{count}</span>
          </button>
        );
      })}
    </div>
  );
}

// Puces défilantes horizontalement (04/10/2026) : pour un choix à plus de deux options (type d'émetteur ou
// d'entreprise), une seule ligne qui défile plutôt qu'une grille qui s'empile — accent lime plutôt que noir plein,
// pour rester dans le registre « filtre », pas « navigation ». Un second tap sur la puce active la retire (quand
// le filtre le permet : filter.onChange reçoit alors la même valeur, à l'appelant de décider s'il l'efface).
function ChipFilterRow({ filter, label }: { filter: WorldKindFilter; label: string }) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-5 sm:px-5" role="group" aria-label={label}>
      {filter.options.map(({ value, label: optLabel, count }) => {
        const active = filter.active === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => filter.onChange(value)}
            aria-pressed={active}
            className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold ${
              active ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink-soft hover:border-lime"
            }`}
          >
            {optLabel} <span className="text-ink-soft">{count}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function WorldHero({
  view = "accueil",
  data,
  firstName,
  kindFilter,
  originFilter,
}: {
  view?: HeroView;
  data: WorldData;
  firstName: string | null;
  kindFilter?: WorldKindFilter;
  // Entreprises seulement (04/10/2026) : filtre nationale/internationale, au-dessus du filtre par type — même
  // ordre que sur la page autonome — pour que toute la logique de filtrage par type reste groupée dans la carte.
  originFilter?: WorldKindFilter;
}) {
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
            { key: "firms", icon: Store, value: data.companies ?? undefined, valueText: data.companies === 0 ? "Bientôt" : undefined, label: "entreprises", short: "entreprises", active: view === "entreprises", urgent: false, onClick: () => navigate("/app/monde/entreprises") },
          ]}
        />
        {view === "entreprises" && originFilter && (
          <div className="mt-3">
            <SegmentedFilter filter={originFilter} label="Origine" />
          </div>
        )}
        {kindFilter && (view === "acheteurs" || view === "entreprises") && (
          <div className="mt-2.5">
            <ChipFilterRow filter={kindFilter} label="Type" />
          </div>
        )}
      </div>
    </section>
  );
}
