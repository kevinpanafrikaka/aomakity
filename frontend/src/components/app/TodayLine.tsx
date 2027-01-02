import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { fetchWeather, type Sky, type Weather } from "../../lib/api";
import { siteHref } from "../../lib/urls";

const SKIES: Record<Sky, string> = {
  soleil: "Ensoleillé",
  nuit: "Nuit claire",
  eclaircies: "Éclaircies",
  "nuit-nuages": "Quelques nuages",
  nuages: "Nuageux",
  brume: "Brume",
  pluie: "Pluie",
  orage: "Orage",
};

// Planche fournie par Kevin (02/01/2027), un fichier par état du ciel. Les nuages et la lune sont blanc cassé : toujours
// les poser sur un fond teinté (bg-lime/20), ils disparaissent sur du blanc.
function SkyIcon({ sky, className }: { sky: Sky; className: string }) {
  return <img src={`/brand/meteo/${sky}.webp`} alt="" width={40} height={40} className={`${className} shrink-0 object-contain`} />;
}

const today = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", options).format(new Date());

// Haut de la carte d'accueil : la date à gauche, la météo du siège à droite ; un clic montre les trois jours suivants.
// Sans réponse du service météo, seule la date s'affiche.
export default function TodayLine({ region }: { region: string | null }) {
  const [weather, setWeather] = useState<Weather | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let current = true;
    fetchWeather(region)
      .then((w) => current && setWeather(w))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [region]);

  return (
    <div>
      <div className="flex min-h-9 items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink-soft">
          <span className="inline-block first-letter:uppercase">{today({ weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
        </p>
        {weather && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={`Météo à ${weather.place} : ${weather.temperature} degrés, ${SKIES[weather.sky].toLowerCase()}. Voir les prochains jours`}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-lime/40 bg-lime/20 pl-2 pr-3 text-sm font-semibold text-ink-soft transition hover:border-lime"
          >
            <SkyIcon sky={weather.sky} className="h-7 w-7" />
            <span className="font-bold text-ink">{weather.temperature}°</span>
            <span className="max-[380px]:hidden">{weather.place}</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        )}
      </div>

      {weather && open && (
        <div className="mb-2 mt-1.5 rounded-lg border border-lime/40 bg-lime/20 px-3 py-1.5">
          <ul className="grid grid-cols-3 gap-2">
            {weather.days.map((day) => (
              <li key={day.date} title={SKIES[day.sky]} className="flex items-center justify-center gap-1.5">
                <SkyIcon sky={day.sky} className="h-8 w-8" />
                <span className="leading-tight">
                  <span className="block text-xs font-semibold text-ink-soft">
                    <span className="inline-block first-letter:uppercase">{new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day.date}T12:00:00Z`))}</span>
                  </span>
                  <span className="text-sm font-bold text-ink">{day.max}°</span>
                  <span className="sr-only">, {SKIES[day.sky]}</span>
                </span>
              </li>
            ))}
          </ul>
          {/* La licence CC BY 4.0 de MET Norway oblige à citer la source : ne pas retirer. Le détail est dans les mentions légales. */}
          <p className="text-right text-[10px] leading-none text-ink-soft">
            <a href={siteHref("/mentions-legales")} target="_blank" rel="noreferrer" className="hover:underline">
              © MET Norway
            </a>
          </p>
        </div>
      )}
    </div>
  );
}
