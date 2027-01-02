import { useCallback, useEffect, useState } from "react";
import { Smartphone, X } from "lucide-react";
import { disablePush, enablePush, getPushState, type PushState } from "../../lib/push";

// Notifications sur l'appareil : le hook partage l'état entre le bandeau de la page Notifications et l'interrupteur des Réglages des alertes.
function usePush() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getPushState().then((value) => !cancelled && setState(value));
    return () => {
      cancelled = true;
    };
  }, []);

  const run = useCallback(async (action: () => Promise<PushState>) => {
    setBusy(true);
    setError(null);
    try {
      setState(await action());
    } catch (err) {
      setError(err instanceof Error && err.message.startsWith("API 401") ? "Reconnecte-toi puis réessaie." : "Impossible d'activer les notifications pour le moment. Réessaie dans un instant.");
      void getPushState().then(setState);
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, error, enable: () => run(enablePush), disable: () => run(disablePush) };
}

const DISMISS_KEY = "makony:push-dismissed";
function dismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

// Bandeau en haut de la page Notifications : invite à activer les notifications de l'appareil (une seule fois, refusable).
export function PushPrompt() {
  const { state, busy, error, enable } = usePush();
  const [hidden, setHidden] = useState(dismissed());
  if (hidden || (state !== "off" && state !== "needs-install")) return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // stockage indisponible : le bandeau reviendra
    }
    setHidden(true);
  }

  return (
    <section className="mt-3 flex items-start gap-3 rounded-xl border border-lime/40 bg-[#f6faf0] p-4 dark:bg-lime/10">
      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-lime">
        {state === "off" ? <img src="/brand/notifications.webp" alt="" width={32} height={32} className="h-8 w-8 object-contain" /> : <Smartphone className="h-5 w-5" aria-hidden="true" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold text-ink">Reçois tes notifications sur cet appareil</p>
        {state === "off" ? (
          <>
            <p className="mt-0.5 text-sm text-ink-soft">Rappels d'échéance, nouveaux appels d'offres de tes sources, nouveautés d'AOMakity : même quand le site est fermé.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => void enable()} disabled={busy} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-lime px-5 text-sm font-bold text-darker hover:opacity-90 disabled:opacity-60">
                {busy ? "Activation…" : "Activer"}
              </button>
              <button type="button" onClick={dismiss} className="inline-flex min-h-11 cursor-pointer items-center rounded px-4 text-sm font-semibold text-ink-soft hover:text-ink">
                Plus tard
              </button>
            </div>
          </>
        ) : (
          <p className="mt-0.5 text-sm text-ink-soft">Sur iPhone et iPad, ajoute d'abord AOMakity à ton écran d'accueil : touche <strong>Partager</strong>, puis <strong>Sur l'écran d'accueil</strong>. Ouvre ensuite l'application depuis cette icône pour activer les notifications.</p>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      </div>
      {state === "needs-install" && (
        <button type="button" onClick={dismiss} aria-label="Fermer" className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-soft hover:bg-white">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </section>
  );
}

// Carte des Réglages des alertes : interrupteur « Notifications sur cet appareil » (chaque appareil se règle séparément).
export function DevicePushCard() {
  const { state, busy, error, enable, disable } = usePush();
  const hints: Record<PushState, string> = {
    on: "Activées sur cet appareil. Elles suivent les réglages de cette page.",
    off: "Reçois les notifications directement sur cet appareil, même quand le site est fermé.",
    denied: "Bloquées dans les réglages de ton navigateur : autorise les notifications pour ce site, puis reviens ici.",
    "needs-install": "Sur iPhone et iPad, ajoute d'abord AOMakity à ton écran d'accueil (Partager, puis Sur l'écran d'accueil).",
    unsupported: "Ce navigateur ne permet pas les notifications sur l'appareil.",
  };
  const disabled = busy || state === null || state === "denied" || state === "needs-install" || state === "unsupported";
  return (
    <div className="border-t border-line">
      <label className={`flex items-start justify-between gap-4 py-3 ${disabled ? "opacity-70" : "cursor-pointer"}`}>
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-ink">Notifications sur cet appareil</span>
          <span className="mt-0.5 block text-sm text-ink-soft">{state ? hints[state] : "Vérification…"}</span>
        </span>
        <input type="checkbox" role="switch" checked={state === "on"} disabled={disabled} onChange={(event) => void (event.target.checked ? enable() : disable())} className="peer sr-only" />
        <span
          aria-hidden="true"
          className="relative mt-0.5 inline-block h-6 w-11 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-lime peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-lime"
        />
      </label>
      {error && <p role="alert" className="pb-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}
