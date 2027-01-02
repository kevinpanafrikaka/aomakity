// Météo de la carte d'accueil (02/01/2027, demande de Kevin). Source : l'institut météo norvégien (MET Norway, api.met.no),
// gratuit, sans clé, licence CC BY 4.0 (usage commercial permis, source citée dans l'app). Open-Meteo écarté : sa version
// gratuite interdit les apps avec abonnement ou publicité. Leurs règles : se nommer dans le User-Agent, garder la réponse en
// cache, 4 décimales au plus, et passer par notre serveur, jamais depuis le navigateur.

const USER_AGENT = "AOMakity/1.0 https://aomakity.com";
const CACHE_SECONDS = 3600;

// Chef-lieu de chaque région. Aucune position de l'utilisateur n'est demandée ni envoyée.
const PLACES: Record<string, [lat: number, lon: number]> = {
  Conakry: [9.6, -13.62],
  "Boké": [10.94, -14.3],
  Kindia: [10.06, -12.87],
  Mamou: [10.38, -12.09],
  "Labé": [11.32, -12.28],
  Faranah: [10.04, -10.74],
  Kankan: [10.39, -9.31],
  "Nzérékoré": [7.76, -8.82],
};

export type Sky = "soleil" | "nuit" | "eclaircies" | "nuit-nuages" | "nuages" | "brume" | "pluie" | "orage";

interface Step {
  time: string; // UTC, et la Guinée est à l'heure UTC toute l'année
  data: {
    instant: { details: { air_temperature?: number } };
    next_1_hours?: { summary: { symbol_code: string } };
    next_6_hours?: { summary: { symbol_code: string } };
  };
}

export interface Weather {
  place: string;
  temperature: number;
  sky: Sky;
  days: { date: string; min: number; max: number; sky: Sky }[]; // demain et les deux jours suivants
}

export function skyOf(code: string): Sky {
  const night = code.endsWith("_night");
  if (code.includes("thunder")) return "orage";
  if (/rain|sleet|snow/.test(code)) return "pluie";
  if (code === "fog") return "brume";
  if (code === "cloudy") return "nuages";
  if (code.startsWith("clearsky")) return night ? "nuit" : "soleil";
  return night ? "nuit-nuages" : "eclaircies"; // fair, partlycloudy
}

const symbol = (step: Step | undefined) => step?.data.next_1_hours?.summary.symbol_code ?? step?.data.next_6_hours?.summary.symbol_code;

export function readForecast(place: string, steps: Step[], now: Date): Weather | null {
  // L'étape en cours est la dernière déjà commencée : une réponse gardée une heure contient aussi des heures passées.
  const current = [...steps].reverse().find((s) => Date.parse(s.time) <= now.getTime()) ?? steps[0];
  const code = symbol(current);
  const temperature = current?.data.instant.details.air_temperature;
  if (!code || temperature === undefined) return null;

  const days: Weather["days"] = [];
  for (let i = 1; i <= 3; i++) {
    const date = new Date(now.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    const ofDay = steps.filter((s) => s.time.startsWith(date));
    const temps = ofDay.flatMap((s) => s.data.instant.details.air_temperature ?? []);
    const noon = ofDay.find((s) => s.time.slice(11, 13) === "12");
    const noonCode = noon?.data.next_6_hours?.summary.symbol_code ?? symbol(noon);
    if (temps.length < 2 || !noonCode) continue;
    days.push({ date, min: Math.round(Math.min(...temps)), max: Math.round(Math.max(...temps)), sky: skyOf(noonCode) });
  }
  return { place, temperature: Math.round(temperature), sky: skyOf(code), days };
}

// La météo est un plus : en cas de panne, `weather: null` et la carte d'accueil s'affiche sans elle.
export async function getWeather(url: URL): Promise<Response> {
  const asked = url.searchParams.get("region") ?? "";
  const place = Object.hasOwn(PLACES, asked) ? asked : "Conakry";
  const [lat, lon] = PLACES[place] as [number, number];
  try {
    const response = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lon}`, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(6000),
      cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": CACHE_SECONDS, "300-599": 60 } },
    });
    if (!response.ok) throw new Error(`MET Norway ${response.status}`);
    const data = (await response.json()) as { properties: { timeseries: Step[] } };
    const weather = readForecast(place, data.properties.timeseries, new Date());
    return Response.json({ ok: true, weather }, { headers: { "Cache-Control": "private, max-age=1800" } });
  } catch (error) {
    console.log(JSON.stringify({ level: "warn", message: "météo indisponible", place, error: String(error) }));
    return Response.json({ ok: true, weather: null });
  }
}
