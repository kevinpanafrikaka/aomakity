import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, LoaderCircle, MailX } from "lucide-react";
import { API_URL } from "../lib/api";

// Page ouverte depuis le lien « Me désabonner » d'un email (rapport quotidien ou alerte instantanée). Aucune connexion : le jeton
// signé du lien suffit. Le lien seul ne désabonne pas (un antivirus ou un aperçu de messagerie l'ouvre parfois automatiquement) :
// il faut cliquer sur le bouton de cette page.
const LABELS: Record<string, { name: string; short: string }> = {
  digest: { name: "le rapport quotidien", short: "rapport quotidien" },
  instant: { name: "les alertes instantanées", short: "alertes instantanées" },
};

type Step = "ask" | "loading" | "off" | "on" | "error";

export default function DesabonnementPage() {
  const [params] = useSearchParams();
  const u = params.get("u") ?? "";
  const k = params.get("k") ?? "";
  const t = params.get("t") ?? "";
  const label = LABELS[k];
  const [step, setStep] = useState<Step>(u && t && label ? "ask" : "error");

  async function change(enable: boolean) {
    setStep("loading");
    try {
      const response = await fetch(`${API_URL}/api/notifications/unsubscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ u, k, t, enable }),
      });
      if (!response.ok) throw new Error(String(response.status));
      setStep(enable ? "on" : "off");
    } catch {
      setStep("error");
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f9f5]">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-xl items-center px-5">
          <a href="/" className="inline-flex min-h-11 shrink-0 items-center">
            <img src="/brand/logo-sombre.png" alt="AOMakity" width={150} height={30} className="h-7 w-auto" />
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-5 pb-20 pt-10">
        <div className="rounded-xl border border-line bg-white p-6 text-center">
          {step === "ask" && label && (
            <>
              <MailX className="mx-auto h-9 w-9 text-lime" aria-hidden="true" />
              <h1 className="mt-3 font-head text-2xl font-bold text-ink">Te désabonner ?</h1>
              <p className="mt-2 text-ink-soft">
                Tu ne recevras plus {label.name} par email. Tu pourras le rétablir à tout moment depuis cette page ou depuis les réglages de tes notifications.
              </p>
              <button
                type="button"
                onClick={() => change(false)}
                className="mt-6 inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-ink px-6 text-sm font-bold text-white hover:opacity-90"
              >
                Confirmer le désabonnement
              </button>
              <p className="mt-4 text-sm">
                <a href="/alertes" className="font-semibold text-ink-soft underline">Gérer mes alertes à la place</a>
              </p>
            </>
          )}
          {step === "loading" && <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-lime" aria-label="Chargement" />}
          {step === "off" && label && (
            <>
              <CheckCircle2 className="mx-auto h-9 w-9 text-lime" aria-hidden="true" />
              <h1 className="mt-3 font-head text-2xl font-bold text-ink">C'est fait</h1>
              <p className="mt-2 text-ink-soft">Tu ne recevras plus le {label.short} par email. Ton compte et tes autres réglages ne changent pas.</p>
              <button
                type="button"
                onClick={() => change(true)}
                className="mt-6 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line px-5 text-sm font-semibold text-ink hover:bg-line"
              >
                Je me suis trompé, réactiver
              </button>
            </>
          )}
          {step === "on" && label && (
            <>
              <CheckCircle2 className="mx-auto h-9 w-9 text-lime" aria-hidden="true" />
              <h1 className="mt-3 font-head text-2xl font-bold text-ink">C'est rétabli</h1>
              <p className="mt-2 text-ink-soft">Tu recevras de nouveau le {label.short}.</p>
              <a href="/app" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-lime px-6 text-sm font-bold text-darker hover:opacity-90">
                Ouvrir AOMakity
              </a>
            </>
          )}
          {step === "error" && (
            <>
              <h1 className="font-head text-2xl font-bold text-ink">Ce lien ne fonctionne pas</h1>
              <p className="mt-2 text-ink-soft">Il est incomplet ou n'est plus valide. Tu peux régler tes emails depuis ton espace.</p>
              <a href="/alertes" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-lime px-6 text-sm font-bold text-darker hover:opacity-90">
                Réglages des alertes
              </a>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
