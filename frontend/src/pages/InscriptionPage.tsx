import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import authConakry from "../assets/auth-conakry.webp";
import Button from "../components/Button";
import GoogleSignInButton from "../components/GoogleSignInButton";
import PasswordInput from "../components/PasswordInput";
import {
  checkEmailExists,
  forgotPassword,
  loginUser,
  registerUser,
  resendVerificationCode,
  verifyEmailCode,
} from "../lib/api";

// Flux "un seul champ email, l'app décide" (demandé par Kevin) : étape 1 = email seul,
// on interroge check-email, puis étape 2 affiche soit "entre ton mot de passe" (compte
// existant → login) soit "crée ton mot de passe" (nouveau compte → register).
// "forgot"/"forgot-sent" : réinitialisation de mot de passe, accessible depuis "login".
// "verify-code" : après register uniquement (Google et login n'en ont pas besoin — voir
// google-auth.ts, email_verified=1 systématique) — décision du 28/09/2026 avec Kevin de
// remplacer le lien de vérification par un code à 6 chiffres tapé à la main, pour éviter
// qu'un scanner de sécurité côté client mail (Outlook Safe Links...) ne consomme le lien
// avant que l'utilisateur ne l'ouvre.
type Step = "email" | "login" | "register" | "verify-code" | "forgot" | "forgot-sent" | "done";

const RESEND_COOLDOWN_SECONDS = 30;

// Petit repère visuel (kicker) repris sur chaque étape : ancre le regard côté formulaire,
// qui n'avait jusque-là aucun élément de marque face à la photo pleine de caractère à
// gauche — feedback direct de Kevin ("rien n'ancre visuellement le côté droit").
function StepHeading({ title, subtitle, center }: { title: string; subtitle?: ReactNode; center?: boolean }) {
  return (
    <div className={center ? "text-center" : undefined}>
      <span aria-hidden="true" className={`mb-4 block h-1 w-8 rounded-full bg-lime ${center ? "mx-auto" : ""}`} />
      <h1 className="font-head text-2xl font-bold text-ink">{title}</h1>
      {subtitle && <p className="mt-2 text-ink-soft">{subtitle}</p>}
    </div>
  );
}

export default function InscriptionPage() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown === 0) return;
    const timer = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const exists = await checkEmailExists(email);
      setStep(exists ? "login" : "register");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (step === "login") {
        await loginUser(email, password);
        setStep("done");
      } else {
        await registerUser(email, password);
        setStep("verify-code");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyCodeSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await verifyEmailCode(code);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendCode() {
    setError(null);
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
    try {
      await resendVerificationCode();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    }
  }

  async function handleForgotSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await forgotPassword(email);
      setStep("forgot-sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  function handleGoogleSuccess() {
    setStep("done");
  }

  return (
    <div className="flex min-h-screen">
      <div className="relative hidden w-1/2 lg:block">
        <img src={authConakry} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-darker/80 via-darker/10 to-transparent" />
        <p className="absolute bottom-12 left-12 right-12 font-head text-2xl font-bold leading-snug text-white">
          Ne rate plus jamais un <span className="italic text-lime">appel d'offres</span> en Guinée
        </p>
      </div>

      <div className="flex w-full flex-col lg:w-1/2">
        <header className="px-6 py-6">
          <a href="/" className="text-sm font-semibold text-ink-soft hover:text-ink">
            ← Retour
          </a>
        </header>

        <main className="flex flex-1 items-center justify-center px-6 pb-16">
          <div className="w-full max-w-sm">
            {step === "done" && (
              <div>
                <StepHeading center title="C'est fait !" subtitle="Ton compte est prêt. Tu peux dès maintenant configurer tes alertes." />
                <div className="mt-6 text-center">
                  <Button href="/">Retour à l'accueil</Button>
                </div>
              </div>
            )}

            {step === "email" && (
              <>
                <StepHeading
                  title="Bienvenue sur Makony"
                  subtitle="Connecte-toi ou crée ton compte — gratuit, sans carte bancaire."
                />

                <div className="mt-6 space-y-6">
                  <form onSubmit={handleEmailSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="email" className="text-sm font-semibold text-ink">
                        Email
                      </label>
                      <input
                        id="email"
                        type="email"
                        required
                        autoFocus
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        aria-describedby={error ? "form-error" : undefined}
                        className="mt-1.5 w-full rounded border border-line px-4 py-2.5 text-[15px] text-ink outline-none focus:border-lime focus:ring-2 focus:ring-lime/40"
                      />
                    </div>

                    {error && (
                      <p id="form-error" role="alert" className="text-sm text-red-600">
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex w-full cursor-pointer items-center justify-center rounded bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loading ? "Vérification..." : "Continuer"}
                    </button>
                  </form>

                  <div className="flex items-center gap-3 text-xs text-ink-soft">
                    <span className="h-px flex-1 bg-line" />
                    ou
                    <span className="h-px flex-1 bg-line" />
                  </div>

                  <div className="space-y-4">
                    <GoogleSignInButton onSuccess={handleGoogleSuccess} onError={setError} />

                    <p className="text-center text-xs text-ink-soft">
                      En continuant, tu acceptes nos{" "}
                      <a href="/conditions-utilisation" className="underline hover:text-ink">
                        conditions d'utilisation
                      </a>
                      .
                    </p>
                  </div>
                </div>
              </>
            )}

            {(step === "login" || step === "register") && (
              <>
                <StepHeading title={step === "login" ? "Content de te revoir" : "Crée ton mot de passe"} subtitle={email} />

                <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-4">
                  <PasswordInput
                    id="password"
                    label="Mot de passe"
                    value={password}
                    onChange={setPassword}
                    autoComplete={step === "register" ? "new-password" : "current-password"}
                    minLength={step === "register" ? 8 : undefined}
                    helperText={step === "register" ? "8 caractères minimum." : undefined}
                    autoFocus
                    errorId={error ? "form-error" : undefined}
                  />

                  {step === "login" && (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setStep("forgot");
                      }}
                      className="block cursor-pointer text-left text-sm font-semibold text-ink-soft hover:text-ink"
                    >
                      Mot de passe oublié ?
                    </button>
                  )}

                  {error && (
                    <p id="form-error" role="alert" className="text-sm text-red-600">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex w-full cursor-pointer items-center justify-center rounded bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? "Chargement..." : step === "login" ? "Se connecter" : "Créer mon compte"}
                  </button>

                  {step === "register" && (
                    <p className="text-center text-xs text-ink-soft">
                      En créant ton compte, tu acceptes nos{" "}
                      <a href="/conditions-utilisation" className="underline hover:text-ink">
                        conditions d'utilisation
                      </a>
                      .
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setStep("email");
                      setPassword("");
                      setError(null);
                    }}
                    className="w-full cursor-pointer rounded py-2 text-center text-sm font-semibold text-ink-soft hover:text-ink"
                  >
                    ← Utiliser un autre email
                  </button>
                </form>
              </>
            )}

            {step === "verify-code" && (
              <>
                <StepHeading
                  title="Vérifie ton adresse email"
                  subtitle={
                    <>
                      On a envoyé un code à <span className="font-semibold text-ink">{email}</span>. Pense à vérifier
                      tes spams si tu ne le vois pas.
                    </>
                  }
                />

                <form onSubmit={handleVerifyCodeSubmit} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="code" className="text-sm font-semibold text-ink">
                      Code à 6 chiffres
                    </label>
                    <input
                      id="code"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="one-time-code"
                      required
                      autoFocus
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      aria-describedby={error ? "form-error" : undefined}
                      className="mt-1.5 w-full rounded border border-line px-4 py-2.5 text-center text-lg font-semibold tracking-[0.5em] text-ink outline-none focus:border-lime focus:ring-2 focus:ring-lime/40"
                    />
                  </div>

                  {error && (
                    <p id="form-error" role="alert" className="text-sm text-red-600">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || code.length !== 6}
                    className="inline-flex w-full cursor-pointer items-center justify-center rounded bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? "Vérification..." : "Vérifier"}
                  </button>

                  <button
                    type="button"
                    onClick={handleResendCode}
                    disabled={resendCooldown > 0}
                    className="w-full cursor-pointer rounded py-2 text-center text-sm font-semibold text-ink-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {resendCooldown > 0 ? `Renvoyer le code (${resendCooldown}s)` : "Renvoyer le code"}
                  </button>
                </form>
              </>
            )}

            {step === "forgot" && (
              <>
                <StepHeading
                  title="Réinitialiser ton mot de passe"
                  subtitle={
                    <>
                      On envoie un lien de réinitialisation à <span className="font-semibold text-ink">{email}</span>.
                    </>
                  }
                />

                <form onSubmit={handleForgotSubmit} className="mt-6 space-y-4">
                  {error && (
                    <p role="alert" className="text-sm text-red-600">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex w-full cursor-pointer items-center justify-center rounded bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? "Envoi..." : "Envoyer le lien de réinitialisation"}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStep("login");
                      setError(null);
                    }}
                    className="w-full cursor-pointer rounded py-2 text-center text-sm font-semibold text-ink-soft hover:text-ink"
                  >
                    ← Retour à la connexion
                  </button>
                </form>
              </>
            )}

            {step === "forgot-sent" && (
              <div>
                <StepHeading
                  center
                  title="Vérifie ta boîte mail"
                  subtitle={
                    <>
                      Si un compte existe pour <span className="font-semibold text-ink">{email}</span>, un lien de
                      réinitialisation vient d'être envoyé. Il expire dans 1 heure.
                    </>
                  }
                />
                <button
                  type="button"
                  onClick={() => {
                    setStep("login");
                    setError(null);
                  }}
                  className="mt-6 w-full cursor-pointer rounded py-2 text-center text-sm font-semibold text-ink-soft hover:text-ink"
                >
                  ← Retour à la connexion
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
