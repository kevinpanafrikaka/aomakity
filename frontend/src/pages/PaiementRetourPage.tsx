import { useEffect, useRef, useState } from "react";
import { PLAN_NAMES as PLAN_NAME_MAP, periodName } from "../lib/planNames";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Check, LoaderCircle, RotateCcw, X } from "lucide-react";
import Button from "../components/Button";
import { fetchSubscription, fetchTransaction, type SubscriptionInfo, type TransactionInfo } from "../lib/api";

// Page où ChapChapPay renvoie le client après le paiement. La confirmation arrive par webhook (payment), parfois
// quelques secondes après le retour : on interroge /status toutes les 3 s pendant environ 1 minute 30.
const POLL_MS = 3000;
const MAX_POLLS = 30;

type View = "checking" | "success" | "failed" | "unknown";

const money = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;
const PLAN_NAMES = { pro: PLAN_NAME_MAP.pro, entreprise: PLAN_NAME_MAP.entreprise } as const;

export default function PaiementRetourPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [view, setView] = useState<View>("checking");
  const [transaction, setTransaction] = useState<TransactionInfo | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const polls = useRef(0);

  useEffect(() => {
    let id = params.get("transactionId");
    if (!id) {
      try {
        id = sessionStorage.getItem("makony:transaction");
      } catch {
        id = null;
      }
    }
    if (!id) {
      setView("unknown");
      return;
    }
    const transactionId = id;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    async function check() {
      try {
        const info = await fetchTransaction(transactionId);
        if (stopped) return;
        setTransaction(info);
        if (info.status === "success") {
          setSubscription(await fetchSubscription().catch(() => null));
          if (!stopped) setView("success");
          return;
        }
        if (info.status === "failed") {
          setView("failed");
          return;
        }
      } catch (err) {
        // 401 : session expirée pendant le paiement → reconnexion, puis retour ici
        if (err instanceof Error && /authentifi/i.test(err.message)) {
          navigate("/inscription", { replace: true });
          return;
        }
      }
      polls.current += 1;
      if (polls.current >= MAX_POLLS) {
        if (!stopped) setView("unknown");
        return;
      }
      timer = setTimeout(check, POLL_MS);
    }
    void check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [params, navigate]);

  const endDate = subscription ? new Date(subscription.current_period_end).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#fafbf8]">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-5">
          <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink">
            AOMakity<span className="text-lime">.</span>
          </a>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 py-12 text-center" aria-live="polite">
        {view === "checking" && (
          <>
            <LoaderCircle className="h-12 w-12 animate-spin text-lime" aria-hidden="true" />
            <h1 className="mt-6 font-head text-2xl font-bold text-ink">Confirmation en cours</h1>
            <p className="mt-2 text-ink-soft">Nous vérifions ton paiement. Cela prend quelques secondes, ne ferme pas cette page.</p>
          </>
        )}

        {view === "success" && transaction && (
          <>
            <span className="animate-pop flex h-20 w-20 items-center justify-center rounded-full bg-darker ring-2 ring-lime/70 shadow-[0_8px_28px_rgba(22,33,26,0.25)]">
              <Check className="h-9 w-9 text-lime" strokeWidth={3} aria-hidden="true" />
            </span>
            <h1 className="mt-6 font-head text-[30px] font-bold leading-tight text-ink">Paiement confirmé</h1>
            <p className="mt-2 text-ink-soft">
              Ton forfait <strong className="text-ink">{PLAN_NAMES[transaction.plan]}</strong> est actif{endDate ? ` jusqu'au ${endDate}` : ""}.
            </p>
            <dl className="mt-6 w-full space-y-2 rounded-2xl border border-line bg-white p-5 text-left text-[15px]">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">Forfait</dt>
                <dd className="font-semibold text-ink">{PLAN_NAMES[transaction.plan]} · {periodName(transaction.plan, transaction.period)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-line pt-2">
                <dt className="text-ink-soft">Montant payé</dt>
                <dd className="font-head text-lg font-bold text-ink">{money(transaction.amount)}</dd>
              </div>
            </dl>
            <Button href="/app" className="mt-8 w-full gap-2">
              Ouvrir AOMakity
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </>
        )}

        {view === "failed" && (
          <>
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-red-50 ring-2 ring-red-200">
              <X className="h-9 w-9 text-red-600" strokeWidth={3} aria-hidden="true" />
            </span>
            <h1 className="mt-6 font-head text-2xl font-bold text-ink">Le paiement n'a pas abouti</h1>
            <p className="mt-2 text-ink-soft">Rien n'a été débité. Tu peux réessayer avec le même moyen de paiement ou un autre.</p>
            <Button href={transaction ? `/abonnement?plan=${transaction.plan}&period=${transaction.period}` : "/abonnement"} className="mt-8 w-full gap-2">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Réessayer
            </Button>
          </>
        )}

        {view === "unknown" && (
          <>
            <h1 className="font-head text-2xl font-bold text-ink">Nous n'avons pas encore de confirmation</h1>
            <p className="mt-2 text-ink-soft">
              Si tu as bien payé, ton forfait s'activera dans quelques minutes : tu n'as rien à refaire. Sinon, tu peux relancer le paiement.
            </p>
            <div className="mt-8 flex w-full flex-col gap-3">
              <Button href="/app" className="w-full">Aller à mon espace</Button>
              <a href="/abonnement" className="inline-flex min-h-11 items-center justify-center rounded-md px-4 text-[15px] font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline">
                Revenir à l'abonnement
              </a>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
