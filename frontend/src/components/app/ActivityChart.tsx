import type { ActivityDay } from "../../lib/api";

const LETTERS = ["D", "L", "M", "M", "J", "V", "S"];

// 7 barres : les arrivées de chaque jour. Aujourd'hui en vert plein, les autres jours en vert clair. Pas de
// bibliothèque de graphiques : quelques <div> suffisent, et tout reste lisible au clavier / lecteur d'écran.
export default function ActivityChart({ days }: { days: ActivityDay[] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  return (
    <figure
      className="rounded-xl border border-line bg-white/80 p-3 backdrop-blur-sm"
      aria-label={`Arrivées des 7 derniers jours : ${total} appels d'offres`}
    >
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-semibold text-ink-soft">Arrivées des 7 derniers jours</span>
        <span className="font-head text-lg font-bold leading-none text-ink">{total}</span>
      </figcaption>
      <div className="mt-2 flex h-14 items-end gap-1.5" role="img" aria-hidden="true">
        {days.map((day, index) => {
          const isToday = index === days.length - 1;
          return (
            <div key={day.date} className="flex h-full flex-1 flex-col justify-end" title={`${day.count} le ${day.date}`}>
              <div
                className={`w-full rounded-t ${isToday ? "bg-lime" : "bg-lime/35"}`}
                style={{ height: `${Math.max(day.count === 0 ? 4 : 10, (day.count / max) * 100)}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5" aria-hidden="true">
        {days.map((day, index) => (
          <span key={day.date} className={`flex-1 text-center text-[10px] font-semibold ${index === days.length - 1 ? "text-ink" : "text-ink-soft"}`}>
            {LETTERS[new Date(`${day.date}T12:00:00`).getDay()]}
          </span>
        ))}
      </div>
    </figure>
  );
}
