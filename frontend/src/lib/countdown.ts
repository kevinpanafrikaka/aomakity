import { useSyncExternalStore } from "react";

// Horloge commune du compte à rebours : un seul minuteur pour toutes les cartes du fil (pas un par carte). Chaque carte
// s'abonne avec sa propre précision (1 s sous 24 h, 1 min au-delà) : React ne redessine que si la valeur change.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  timer ??= setInterval(() => listeners.forEach((l) => l()), 1000);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export function useNow(stepMs: number): number {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / stepMs) * stepMs,
    () => 0
  );
}

// La date limite court jusqu'à 23h59m59s du jour indiqué (heure locale) : la plupart des sources ne donnent que le jour.
export function deadlineEnd(value: string | null): number | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const end = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59).getTime();
  return Number.isNaN(end) ? null : end;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function formatRemaining(ms: number): { text: string; urgent: boolean; closed: boolean } {
  if (ms < 0) return { text: "Clôturé", urgent: false, closed: true };
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  if (days >= 1) {
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    return { text: `${days} j ${hours} h`, urgent: days < 3, closed: false };
  }
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return { text: `${pad(h)}:${pad(m)}:${pad(s)}`, urgent: true, closed: false };
}
