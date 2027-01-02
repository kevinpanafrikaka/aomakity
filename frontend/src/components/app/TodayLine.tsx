import { useEffect, useState } from "react";
import { ChevronDown, Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSun, Moon, Sun, type LucideIcon } from "lucide-react";
import { fetchWeather, type Sky, type Weather } from "../../lib/api";

const SKIES: Record<Sky, { icon: LucideIcon; label: string }> = {
  soleil: { icon: Sun, label: "Ensoleillé" },
  nuit: { icon: Moon, label: "Nuit claire" },
  eclaircies: { icon: CloudSun, label: "Éclaircies" },
  "nuit-nuages": { icon: CloudMoon, label: "Quelques nuages" },
  nuages: { icon: Cloud, label: "Nuageux" },
  brume: { icon: CloudFog, label: "Brume" },
  pluie: { icon: CloudRain, label: "Pluie" },
  orage: { icon: CloudLightning, label: "Orage" },
};

function SkyIcon({ sky, className }: { sky: Sky; className: string }) {
  const Icon = SKIES[sky].icon;
  return <Icon className={`${className} shrink-0 text-lime-deep`} aria-hidden="true" />;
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
            aria-label={`Météo à ${weather.place} : ${weather.temperature} degrés, ${SKIES[weather.sky].label.toLowerCase()}. Voir les prochains jours`}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-white px-3 text-sm font-semibold text-ink-soft transition hover:border-lime"
          >
            <SkyIcon sky={weather.sky} className="h-5 w-5" />
            <span className="font-bold text-ink">{weather.temperature}°</span>
            <span className="max-[380px]:hidden">{weather.place}</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        )}
      </div>

      {weather && open && (
        <div className="mb-3 mt-2 rounded-lg border border-line bg-white p-3">
          <ul className="grid grid-cols-3 gap-2 text-center">
            {weather.days.map((day) => (
              <li key={day.date} className="flex flex-col items-center gap-1">
                <span className="text-xs font-semibold text-ink-soft">
                  <span className="inline-block first-letter:uppercase">{new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day.date}T12:00:00Z`))}</span>
                </span>
                <SkyIcon sky={day.sky} className="h-7 w-7" />
                <span className="text-sm font-bold text-ink">
                  {day.max}° <span className="font-semibold text-ink-soft">{day.min}°</span>
                </span>
                <span className="text-xs text-ink-soft">{SKIES[day.sky].label}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-center text-[11px] text-ink-soft">
            Prévisions :{" "}
            <a href="https://www.met.no/en" target="_blank" rel="noreferrer" className="underline">
              MET Norway
            </a>
            {" "}(
            <a href="https://creativecommons.org/licenses/by/4.0/deed.fr" target="_blank" rel="noreferrer" className="underline">
              CC BY 4.0
            </a>
            )
          </p>
        </div>
      )}
    </div>
  );
}
