import { useState, type FormEvent } from "react";
import { ArrowLeft, Check, Globe, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import { INPUT_CLASS } from "./OrganisationFields";
import { CONTACT_EMAIL } from "../lib/contact";
import { confirmCompanyCode, sendCompanyCode, type CompanyVerification } from "../lib/api";

// Vérification de l'entreprise dans « Mon entreprise » (27/12/2026, décisions de Kevin). Toute entreprise doit être
// vérifiée pour répondre à un appel d'offres ou en publier un sur AOMakity. Deux conditions :
//   1. un site web à son nom (kevin.com) ;
//   2. une adresse email sur ce même domaine (prenom@kevin.com), confirmée par un code à 6 chiffres.
// Pas de document ni d'examen manuel : une adresse sur un autre domaine est refusée par le serveur.
// Les étapes s'affichent l'une après l'autre (site → adresse → code), chacune avec sa propre explication.

type Step = 1 | 2 | 3;

const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: "Site web" },
  { n: 2, label: "Adresse email" },
  { n: 3, label: "Code" },
];

const PRIMARY =
  "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-6 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100";
const SECONDARY =
  "inline-flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-line px-5 text-[15px] font-semibold text-ink-soft hover:border-ink/30 hover:text-ink";
const LINK = "cursor-pointer font-semibold text-[#4F7A22] underline-offset-2 hover:underline";

function Progress({ step }: { step: Step }) {
  return (
    <ol className="mt-5 grid grid-cols-3 gap-2" aria-label={`Étape ${step} sur 3`}>
      {STEPS.map((s) => {
        const done = s.n < step;
        const current = s.n === step;
        return (
          <li key={s.n} aria-current={current ? "step" : undefined}>
            <span className={`block h-1.5 rounded-full ${done || current ? "bg-lime" : "bg-line"}`} />
            <span className={`mt-1.5 flex items-center gap-1 text-xs font-semibold ${current ? "text-ink" : "text-ink-soft"}`}>
              {done && <Check className="h-3 w-3 text-[#4F7A22]" aria-hidden="true" />}
              {s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function StepHead({ n, title, children }: { n: Step; title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-ink-soft">Étape {n} sur 3</p>
      <h3 className="mt-1 font-head text-lg font-bold text-ink">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{children}</p>
    </div>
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
  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noCode, setNoCode] = useState(false);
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

  function go(next: Step) {
    setError(null);
    setNoCode(false);
    setStep(next);
  }

  function onSend(event?: FormEvent) {
    event?.preventDefault();
    void run(async () => {
      const result = await sendCompanyCode(email.trim());
      setSentTo(result.maskedEmail);
      setCode("");
      setNoCode(false);
      setStep(3);
    });
  }

  function onConfirm(event: FormEvent) {
    event.preventDefault();
    void run(async () => onVerified(await confirmCompanyCode(code)));
  }

  // L'adresse tapée doit finir par le domaine du site : on le signale avant même l'envoi.
  const typedDomain = email.includes("@") ? (email.split("@")[1] ?? "").trim().toLowerCase() : "";
  const wrongDomain = Boolean(
    domain && typedDomain.includes(".") && typedDomain !== domain && !typedDomain.endsWith(`.${domain}`) && !domain.endsWith(`.${typedDomain}`),
  );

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
        Seules les entreprises vérifiées peuvent répondre aux appels d'offres et en publier sur AOMakity. La vérification
        confirme que ton entreprise contrôle son site web. Elle prend 2 minutes.
      </p>

      <Progress step={step} />

      <div className="mt-6 rounded-xl bg-[#f6f8f3] p-4 sm:p-5" aria-live="polite">
        {/* Étape 1 : le site web */}
        {step === 1 && (
          <div className="space-y-4">
            <StepHead n={1} title="Ton site web">
              {domain
                ? "C'est l'adresse de ton site qui sert de preuve. Vérifie que c'est bien celui de ton entreprise."
                : verification.hasWebsite
                  ? "Le site de ta fiche ne peut pas servir de preuve : une page Facebook, LinkedIn ou un site gratuit n'appartient pas à ton entreprise. Indique l'adresse de ton propre site."
                  : "Pour être vérifiée, ton entreprise doit avoir son propre site web. Ajoute son adresse à ta fiche."}
            </StepHead>
            {domain && (
              <p className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2.5 text-[15px] font-semibold text-ink">
                <Globe className="h-4 w-4 text-[#4F7A22]" aria-hidden="true" />
                {domain}
              </p>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {domain ? (
                <>
                  <button type="button" onClick={() => go(2)} className={PRIMARY}>
                    C'est bien mon site
                  </button>
                  <button type="button" onClick={onAddWebsite} className={`${LINK} text-sm sm:ml-2`}>
                    Changer le site
                  </button>
                </>
              ) : (
                <button type="button" onClick={onAddWebsite} className={PRIMARY}>
                  {verification.hasWebsite ? "Changer le site" : "Ajouter mon site"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Étape 2 : l'adresse email sur le domaine du site */}
        {step === 2 && domain && (
          <form onSubmit={onSend} noValidate className="space-y-4">
            <StepHead n={2} title="Ton adresse professionnelle">
              Saisis une adresse qui se termine par <span className="font-semibold text-ink">@{domain}</span>. Nous y enverrons un code :
              le recevoir prouve que ton entreprise contrôle ce site.
            </StepHead>
            <div>
              <label htmlFor="verify-email" className="sr-only">
                Adresse email en @{domain}
              </label>
              <input
                id="verify-email"
                type="email"
                autoComplete="email"
                placeholder={`contact@${domain}`}
                className={INPUT_CLASS}
                value={email}
                aria-invalid={wrongDomain}
                aria-describedby={wrongDomain ? "verify-email-hint" : undefined}
                onChange={(e) => setEmail(e.target.value)}
              />
              {wrongDomain && (
                <p id="verify-email-hint" className="mt-1.5 text-sm text-red-700">
                  L'adresse doit se terminer par @{domain}.
                </p>
              )}
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <button type="button" onClick={() => go(1)} className={SECONDARY}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Retour
              </button>
              <button type="submit" disabled={busy || !email.includes("@") || wrongDomain} className={`${PRIMARY} sm:flex-1`}>
                {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Recevoir le code
              </button>
            </div>
          </form>
        )}

        {/* Étape 3 : le code */}
        {step === 3 && sentTo && (
          <form onSubmit={onConfirm} noValidate className="space-y-4">
            <StepHead n={3} title="Le code de vérification">
              Nous avons envoyé un code à 6 chiffres à <span className="font-semibold text-ink">{sentTo}</span>. Saisis-le ci-dessous :
              il est valable 10 minutes.
            </StepHead>
            <div>
              <label htmlFor="verify-code" className="sr-only">
                Code à 6 chiffres
              </label>
              <input
                id="verify-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="••••••"
                className={`${INPUT_CLASS} text-center font-mono text-2xl tracking-[0.4em] sm:max-w-[14rem]`}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <button type="button" onClick={() => go(2)} className={SECONDARY}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Retour
              </button>
              <button type="submit" disabled={busy || code.length !== 6} className={`${PRIMARY} sm:flex-1`}>
                {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Vérifier mon entreprise
              </button>
            </div>
            {!noCode ? (
              <button type="button" onClick={() => setNoCode(true)} className={`${LINK} text-sm`}>
                Je n'ai pas reçu le code
              </button>
            ) : (
              <div className="rounded-lg border border-line bg-white p-3 text-sm text-ink-soft">
                <p className="flex items-start gap-2">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#4F7A22]" aria-hidden="true" />
                  <span>
                    Regarde dans les courriers indésirables. L'envoi peut prendre une minute.{" "}
                    <button type="button" disabled={busy} onClick={() => onSend()} className={LINK}>
                      Renvoyer le code
                    </button>{" "}
                    ou{" "}
                    <button type="button" onClick={() => go(2)} className={LINK}>
                      utiliser une autre adresse
                    </button>
                    .
                  </span>
                </p>
              </div>
            )}
          </form>
        )}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-ink-soft">
        Une difficulté ?{" "}
        <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Vérification de mon entreprise")}`} className={LINK}>
          Écris-nous à {CONTACT_EMAIL}
        </a>
        .
      </p>
    </section>
  );
}
