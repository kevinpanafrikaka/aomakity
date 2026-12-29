import { Timer } from "lucide-react";
import { deadlineEnd, formatRemaining, useNow } from "../lib/countdown";

// « Temps restant » : « 3 j 4 h » puis, sous 24 h, un décompte HH:MM:SS qui court jusqu'à 23h59 du jour limite.
export default function Countdown({ deadline }: { deadline: string | null }) {
  const end = deadlineEnd(deadline);
  const remaining = end === null ? null : end - Date.now();
  // Précision : à la seconde sous 24 h, à la minute au-delà (moins de redessins).
  const now = useNow(remaining !== null && remaining < 86_400_000 ? 1000 : 60_000);
  if (end === null) return null;
  const { text, urgent, closed } = formatRemaining(end - now);
  return <TimerPill text={closed ? text : `Reste ${text}`} tone={closed ? "off" : urgent ? "urgent" : "normal"} />;
}

const TONES = {
  off: "bg-line text-ink-soft",
  urgent: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  normal: "bg-surface text-ink-soft",
};

// Pastille seule, sans horloge : sert aussi aux AO dont le minuteur ne tourne pas (brouillon, clôturé avant la date).
export function TimerPill({ text, tone = "off" }: { text: string; tone?: keyof typeof TONES }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${TONES[tone]}`}
      title="Temps restant avant la date limite"
    >
      <Timer className="h-3.5 w-3.5" aria-hidden="true" />
      {text}
    </span>
  );
}
