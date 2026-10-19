import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, LoaderCircle, Ticket, X } from "lucide-react";
import { checkPromoCode, type PaidPlan, type PromoCheck } from "../lib/api";

// Carte « Code promotionnel » (13/10/2026, décision de Kevin ; textes rendus plus professionnels le 19/10/2026) :
// s'ouvre quand on clique sur un forfait de la page d'abonnement. « Continuer sans code » (ou Échap, ou un clic à côté) ferme la carte et laisse le chemin de paiement habituel ;
// un code valide est vérifié ici, puis la page passe en mode « offert » (même mécanisme que le lien ?promo=CODE).
const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

const REASONS: Record<string, string> = {
  not_found: "Ce code est introuvable. Vérifie la saisie et réessaie.",
  already_used: "Ce code a déjà été utilisé.",
  expired: "Ce code promotionnel a expiré.",
};

export default function PromoCodeCard({
  chosenPlan,
  planNames,
  onApply,
  onClose,
}: {
  chosenPlan: PaidPlan;
  planNames: Record<PaidPlan, string>;
  onApply: (code: string, check: Extract<PromoCheck, { valid: true }>) => void;
  onClose: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Extract<PromoCheck, { valid: true }> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function verify(e: FormEvent) {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,16}$/.test(clean)) {
      setError("Le format du code n'est pas valide : 4 à 16 lettres ou chiffres, sans espace ni tiret.");
      return;
    }
    setBusy(true);
    setError(null);
    setFound(null);
    try {
      const check = await checkPromoCode(clean);
      if (check.valid) setFound(check);
      else setError(REASONS[check.reason] ?? REASONS.not_found!);
    } catch (err) {
      setError(err instanceof Error ? err.message : "La vérification du code a échoué. Réessaie dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-darker/60 p-0 sm:items-center sm:p-5" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="promo-card-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-t-2xl bg-white p-6 shadow-2xl sm:rounded-2xl sm:p-7"
      >
        <button type="button" onClick={onClose} aria-label="Fermer" className="absolute right-3 top-3 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-line hover:text-ink">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-lime/20 text-lime-deep">
          <Ticket className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 id="promo-card-title" className="mt-3 font-head text-2xl font-bold text-ink">Code promotionnel</h2>
        <p className="mt-1.5 text-sm text-ink-soft">
          Si AOMakity ou l'un de ses partenaires t'a communiqué un code, saisis-le pour l'appliquer à ton abonnement. Sinon, poursuis vers le paiement du forfait {planNames[chosenPlan]}.
        </p>

        {!found ? (
          <form onSubmit={verify} noValidate className="mt-5">
            <label htmlFor="promo-code" className="block text-sm font-semibold text-ink">Ton code</label>
            <div className="mt-1.5 flex gap-2">
              <input
                ref={inputRef}
                id="promo-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 16).toUpperCase());
                  setError(null);
                }}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="Saisis ton code"
                className="min-h-11 min-w-0 flex-1 rounded-md border border-line bg-white px-3 font-mono text-base tracking-wider text-ink placeholder:font-sans placeholder:tracking-normal placeholder:text-ink-soft/60 focus:border-lime-deep focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || code.length < 4}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-lime px-4 text-sm font-semibold text-ink hover:bg-[#9ccc65] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-label="Vérification" /> : "Appliquer"}
              </button>
            </div>
            {error && <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          </form>
        ) : (
          <div className="mt-5 rounded-xl border border-lime/50 bg-lime/10 p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-lime-deep">
              <Check className="h-4 w-4" aria-hidden="true" /> Code valide
            </p>
            <p className="mt-1 font-semibold text-ink">
              Forfait {planNames[found.plan]} offert {found.endsAt ? `jusqu'au ${dateFr(found.endsAt)}` : `pour ${found.durationDays} jours`}. Aucun paiement requis.
            </p>
            {found.plan !== chosenPlan && (
              <p className="mt-1 text-sm text-ink-soft">Ce code s'applique au forfait {planNames[found.plan]} et remplace le forfait {planNames[chosenPlan]} sélectionné.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onApply(code.trim().toUpperCase(), found)}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-md bg-lime px-4 text-sm font-semibold text-ink hover:bg-[#9ccc65]"
              >
                Appliquer ce code
              </button>
              <button type="button" onClick={() => setFound(null)} className="inline-flex min-h-11 cursor-pointer items-center rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
                Saisir un autre code
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md border border-line px-4 text-sm font-semibold text-ink hover:bg-surface"
        >
          Continuer sans code
        </button>
      </div>
    </div>
  );
}
