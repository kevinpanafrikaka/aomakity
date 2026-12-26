import { useCallback, useEffect, useRef, useState } from "react";
import { PLAN_NAMES as PLAN_NAME_MAP } from "../lib/planNames";
import { useNavigate } from "react-router-dom";
import { Frame, useEmbedded } from "../lib/embedded";
import { ArrowLeft, Check, CircleAlert, Clock, LoaderCircle, Receipt, X } from "lucide-react";
import {
  cancelSubscription,
  fetchMyProfile,
  fetchPayments,
  fetchSubscription,
  resumeSubscription,
  rememberNext,
  type PaymentRecord,
  type SubscriptionInfo,
} from "../lib/api";

// « Mon abonnement » : état du forfait, résiliation (l'accès reste actif jusqu'à la fin de la période payée —
// il n'y a aucun prélèvement automatique) et historique des paiements.

const PLAN_NAMES = { pro: PLAN_NAME_MAP.pro, entreprise: PLAN_NAME_MAP.entreprise } as const;
const PERIOD_NAMES = { monthly: "mensuel", annual: "annuel" } as const;

const money = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;
const dateFr = (iso: string) => new Date(iso.includes("T") ? iso : iso.replace(" ", "T") + "Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

const STATUS: Record<PaymentRecord["status"], { label: string; className: string; icon: typeof Check }> = {
  success: { label: "Payé", className: "bg-lime/15 text-lime-deep", icon: Check },
  pending: { label: "En attente", className: "bg-line text-ink-soft", icon: Clock },
  failed: { label: "Échoué", className: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300", icon: X },
};

export default function CompteAbonnementPage() {
  const navigate = useNavigate();
  const embedded = useEmbedded();
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    const profile = await fetchMyProfile();
    if (!profile) {
      rememberNext("/compte");
      navigate("/inscription", { replace: true });
      return;
    }
    const [sub, list] = await Promise.all([fetchSubscription(), fetchPayments()]);
    setSubscription(sub);
    setPayments(list);
    setReady(true);
  }, [navigate]);

  useEffect(() => {
    load().catch(() => {
      setError("Impossible de charger ton abonnement. Vérifie ta connexion et réessaie.");
      setReady(true);
    });
  }, [load]);

  // L'utilisateur qui ouvre la confirmation arrive directement sur son bouton (clavier et lecteur d'écran).
  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  async function change(action: "cancel" | "resume") {
    setBusy(true);
    setError(null);
    try {
      setSubscription(await (action === "cancel" ? cancelSubscription() : resumeSubscription()));
      setConfirming(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de modifier l'abonnement. Réessaie dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <div className={`flex items-center justify-center ${embedded ? "py-20" : "min-h-screen"}`}>
        <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
      </div>
    );
  }

  const running = subscription && subscription.status !== "expired" && Date.parse(subscription.current_period_end) > Date.now() ? subscription : null;
  const cancelled = running?.status === "cancelled";

  return (
    <Frame
      outerClass="min-h-screen bg-[#fafbf8]"
      header={
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink">
            AOMakity<span className="text-lime">.</span>
          </a>
          <a href="/app" className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Retour
          </a>
        </div>
      </header>
      }
      mainClass="mx-auto max-w-3xl px-5 pb-24 pt-8 sm:pt-12"
    >
        <h1 className="font-head text-3xl font-bold text-ink">Mon abonnement</h1>

        {error && (
          <p role="alert" className="mt-5 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950 dark:text-red-300">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}

        {/* État du forfait */}
        <section className="mt-6 overflow-hidden rounded-2xl bg-darker p-6 text-white shadow-[0_14px_40px_rgba(22,33,26,0.2)] sm:p-7">
          {running ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-lime">{cancelled ? "Résilié" : "Actif"}</p>
              <p className="mt-1 font-head text-3xl font-bold">Forfait {PLAN_NAMES[running.plan]}</p>
              <p className="mt-2 text-[15px] text-white/80">
                {cancelled
                  ? `Tu as résilié ton abonnement. Tu gardes l'accès à ton forfait jusqu'au ${dateFr(running.current_period_end)}, puis ton compte repasse en Free.`
                  : `Actif jusqu'au ${dateFr(running.current_period_end)}. Aucun prélèvement automatique : tu choisis toi-même quand renouveler.`}
              </p>
            </>
          ) : (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-lime">Forfait actuel</p>
              <p className="mt-1 font-head text-3xl font-bold">Free</p>
              <p className="mt-2 text-[15px] text-white/80">
                Tu n'as pas d'abonnement en cours. Avec Nakry ou Nimba, on te prévient des appels d'offres qui te correspondent.
              </p>
            </>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <a
              href={running ? `/abonnement?plan=${running.plan}` : "/abonnement?plan=pro"}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-lime px-5 text-center text-[15px] font-bold text-darker transition-opacity duration-150 hover:opacity-90 active:scale-[0.97] sm:w-auto"
            >
              {running ? "Renouveler ou changer de forfait" : "Voir les forfaits"}
            </a>
            {running && cancelled && (
              <button
                type="button"
                disabled={busy}
                onClick={() => change("resume")}
                className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded border border-white/30 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Annuler la résiliation
              </button>
            )}
          </div>
        </section>

        {/* Résiliation */}
        {running && !cancelled && (
          <section className="mt-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
            {!confirming ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-head text-lg font-bold text-ink">Résilier mon abonnement</h2>
                  <p className="mt-0.5 text-sm text-ink-soft">Tu gardes l'accès jusqu'au {dateFr(running.current_period_end)}.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-line px-4 text-sm font-semibold text-ink-soft hover:border-red-300 hover:text-red-700"
                >
                  Résilier
                </button>
              </div>
            ) : (
              <div role="alertdialog" aria-labelledby="cancel-title" aria-describedby="cancel-desc">
                <h2 id="cancel-title" className="font-head text-lg font-bold text-ink">Confirmer la résiliation ?</h2>
                <p id="cancel-desc" className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                  Tu gardes ton forfait {PLAN_NAMES[running.plan]} jusqu'au {dateFr(running.current_period_end)}. Ensuite, ton compte repasse en Free et tu ne reçois plus d'alertes. Tu pourras revenir sur ta décision tant que cette date n'est pas passée.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    ref={confirmRef}
                    type="button"
                    disabled={busy}
                    onClick={() => change("cancel")}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    Oui, résilier
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirming(false)}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line px-5 text-sm font-semibold text-ink hover:border-lime"
                  >
                    Garder mon abonnement
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Historique */}
        <section className="mt-8">
          <h2 className="flex items-center gap-2 font-head text-xl font-bold text-ink">
            <Receipt className="h-5 w-5 text-lime" aria-hidden="true" />
            Historique des paiements
          </h2>
          {payments.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-line bg-white p-8 text-center">
              <p className="font-semibold text-ink">Aucun paiement pour le moment</p>
              <p className="mt-1 text-sm text-ink-soft">Tes paiements et leurs reçus apparaîtront ici.</p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
              {payments.map((payment) => {
                const status = STATUS[payment.status];
                return (
                  <li key={payment.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-4 sm:px-5">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">
                        {PLAN_NAMES[payment.plan]} · {PERIOD_NAMES[payment.period]}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        {dateFr(payment.created_at)} · Réf. {payment.id.slice(0, 8).toUpperCase()}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-head text-lg font-bold text-ink">{money(payment.amount)}</span>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}>
                        <status.icon className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                        {status.label}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
    </Frame>
  );
}
