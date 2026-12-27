import { useState, type FormEvent } from "react";
import { Check, Globe, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import { INPUT_CLASS } from "./OrganisationFields";
import { confirmCompanyCode, sendCompanyCode, type CompanyVerification } from "../lib/api";

// Vérification de l'entreprise dans « Mon entreprise » (27/12/2026, décision de Kevin). Deux conditions :
//   1. un site web à son nom (kevin.com) ;
//   2. une adresse email sur ce même domaine (prenom@kevin.com), confirmée par un code à 6 chiffres.
// Pas de document ni d'examen manuel : une adresse sur un autre domaine est refusée par le serveur.

const PRIMARY =
  "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-6 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100";

function Step({ done, index, title, children }: { done: boolean; index: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? "bg-lime text-ink" : "border border-line bg-white text-ink-soft"}`}
      >
        {done ? <Check className="h-3.5 w-3.5" /> : index}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">
          {title}
          <span className="sr-only">{done ? " : fait" : " : à faire"}</span>
        </p>
        <div className="mt-0.5 text-sm text-ink-soft">{children}</div>
      </div>
    </li>
  );
}

export default function CompanyVerificationCard({
  verification,
  onAddWebsite,
  onVerified,
}: {
  verification: CompanyVerification;
  onAddWebsite: () => void;
  onVerified: (v: CompanyVerification) => void;
}) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const domain = verification.domain;

  async function run(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  function onSend(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const result = await sendCompanyCode(email.trim());
      setSentTo(result.maskedEmail);
      setCode("");
    });
  }

  function onConfirm(event: FormEvent) {
    event.preventDefault();
    void run(async () => onVerified(await confirmCompanyCode(code)));
  }

  // L'adresse tapée doit finir par le domaine du site : on le signale avant même l'envoi.
  const typedDomain = email.includes("@") ? email.split("@")[1]?.trim().toLowerCase() ?? "" : "";
  const wrongDomain = Boolean(domain && typedDomain.includes(".") && typedDomain !== domain && !typedDomain.endsWith(`.${domain}`) && !domain.endsWith(`.${typedDomain}`));

  return (
    <section id="verification" aria-labelledby="verification-title" className="scroll-mt-24 rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-7">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-lime/15 ring-1 ring-lime/30">
          <ShieldCheck className="h-5 w-5 text-[#4F7A22]" aria-hidden="true" />
        </span>
        <h2 id="verification-title" className="font-head text-xl font-bold leading-tight text-ink">
          Vérifie ton entreprise
        </h2>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-ink-soft">
        Le badge vert indique que cette page appartient bien à ton entreprise. Il est obligatoire pour publier des appels d'offres.
      </p>

      <ol className="mt-5 space-y-4">
        <Step done={Boolean(domain)} index={1} title="Un site web à ton nom">
          {domain ? (
            <span className="inline-flex items-center gap-1 font-semibold text-ink">
              <Globe className="h-3.5 w-3.5 text-[#4F7A22]" aria-hidden="true" />
              {domain}
            </span>
          ) : (
            <>
              {verification.hasWebsite
                ? "Une page Facebook, LinkedIn ou une adresse de messagerie ne suffit pas : il faut le site de ton entreprise."
                : "Ajoute l'adresse du site de ton entreprise."}{" "}
              <button type="button" onClick={onAddWebsite} className="cursor-pointer font-semibold text-[#4F7A22] hover:underline">
                {verification.hasWebsite ? "Changer le site" : "Ajouter le site"}
              </button>
            </>
          )}
        </Step>
        <Step done={false} index={2} title="Une adresse email sur ce site">
          {domain ? (
            <>
              Par exemple <span className="font-semibold text-ink">contact@{domain}</span>. Tu y recevras un code à 6 chiffres.
            </>
          ) : (
            "Une adresse qui se termine par le nom de ton site, pour prouver que tu y as accès."
          )}
        </Step>
      </ol>

      {domain && !sentTo && (
        <form onSubmit={onSend} noValidate className="mt-6 space-y-3 rounded-xl bg-[#f6f8f3] p-4">
          <label htmlFor="verify-email" className="block text-sm font-semibold text-ink">
            Ton adresse en @{domain}
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="verify-email"
              type="email"
              autoComplete="email"
              placeholder={`prenom@${domain}`}
              className={`${INPUT_CLASS} sm:flex-1`}
              value={email}
              aria-invalid={wrongDomain}
              aria-describedby={wrongDomain ? "verify-email-hint" : undefined}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button type="submit" disabled={busy || !email.includes("@") || wrongDomain} className={PRIMARY}>
              {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Recevoir le code
            </button>
          </div>
          {wrongDomain && (
            <p id="verify-email-hint" className="text-sm text-red-700">
              L'adresse doit se terminer par @{domain}.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
        </form>
      )}

      {sentTo && (
        <form onSubmit={onConfirm} noValidate className="mt-6 space-y-3 rounded-xl bg-[#f6f8f3] p-4">
          <p className="flex items-start gap-2 text-sm text-ink">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#4F7A22]" aria-hidden="true" />
            <span>
              Code envoyé à <span className="font-semibold">{sentTo}</span>. Il expire dans 10 minutes ; pense aux courriers indésirables.
            </span>
          </p>
          <label htmlFor="verify-code" className="block text-sm font-semibold text-ink">
            Code à 6 chiffres
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="verify-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className={`${INPUT_CLASS} text-center font-mono text-2xl tracking-[0.4em] sm:w-48`}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            <button type="submit" disabled={busy || code.length !== 6} className={PRIMARY}>
              {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Vérifier
            </button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              setSentTo(null);
              setError(null);
            }}
            className="cursor-pointer text-sm font-semibold text-[#4F7A22] hover:underline"
          >
            Changer d'adresse ou renvoyer un code
          </button>
        </form>
      )}

      {domain && (
        <p className="mt-4 text-xs leading-relaxed text-ink-soft">
          Pas encore d'adresse en @{domain} ? Ton hébergeur ou ton prestataire web peut t'en créer une en quelques minutes.
        </p>
      )}
    </section>
  );
}
