import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { claimAomGift, fetchAomGift } from "../../lib/api";
import { Coin } from "../aom/Aom";

// 20 AOM offerts au lancement (décisions de Kevin du 27/12/2026) : une fois par entreprise vérifiée, à partir du
// 12/01/2027, pour les comptes créés au plus tard le 07/02/2027 (inscrits avant le 12/01 compris). Dès que le compte y a droit, les AOM sont versés sans clic ; avant, on invite à vérifier l'entreprise.
export default function AomGiftBanner({ onReceived }: { onReceived?: () => void }) {
  const [view, setView] = useState<"hidden" | "verify" | "received">("hidden");
  const [amount, setAmount] = useState(20);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const gift = await fetchAomGift();
        setAmount(gift.aom);
        if (gift.status === "needs_verification") setView("verify");
        if (gift.status !== "eligible") return;
        await claimAomGift();
        setView("received");
        onReceived?.();
      } catch {
        // Service indisponible : rien n'est affiché, le cadeau sera proposé à la prochaine visite.
      }
    })();
  }, [onReceived]);

  if (view === "hidden") return null;
  const received = view === "received";
  return (
    <div role={received ? "status" : undefined} className="relative mb-4 flex items-center gap-4 rounded-2xl bg-amber-300 p-4 pr-12 text-darker">
      <Coin size={52} />
      <div className="min-w-0">
        <p className="font-head text-lg font-bold leading-tight">{received ? `${amount} AOM offerts sont sur ton solde` : `${amount} AOM offerts à ton entreprise`}</p>
        <p className="mt-0.5 text-sm">
          {received ? "Utilise-les pour un forfait ou pour publier un appel d'offres." : "Vérifie-la avec ton site web et un email du même domaine."}
        </p>
        <a
          href={received ? "/app/solde" : "/app/organisation#verification"}
          className="mt-2.5 inline-flex min-h-11 items-center rounded-lg bg-darker px-4 text-sm font-bold text-[#fff] hover:bg-[#1f2a22]"
        >
          {received ? "Voir mon solde" : "Vérifier mon entreprise"}
        </a>
      </div>
      <button
        type="button"
        onClick={() => setView("hidden")}
        aria-label="Masquer"
        className="absolute right-1 top-1 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-darker/60 hover:bg-darker/10 hover:text-darker"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
