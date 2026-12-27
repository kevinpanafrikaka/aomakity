import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Bell, CircleCheck, Eye, EyeOff, LoaderCircle, Mail, Pencil, Sparkles, Layers } from "lucide-react";
import authConakry from "../assets/auth-conakry.webp";
import Button from "../components/Button";
import GoogleSignInButton from "../components/GoogleSignInButton";
import RotatingWord from "../components/landing/RotatingWord";
import { siteHref } from "../lib/urls";
import {
  checkEmailExists,
  fetchSourceCount,
  fetchMyProfile,
  forgotPassword,
  loginUser,
  registerUser,
  resetPassword,
  sendSignupCode,
  takeNext,
  verifySignupCode,
} from "../lib/api";
import { hasSessionHint } from "../lib/session";
import { captureSpaceFromUrl } from "../lib/space";

// Flux "un seul champ email, l'app décide" (demandé par Kevin) : étape 1 = email seul,
// on interroge check-email, puis étape 2 affiche soit "entre ton mot de passe" (compte
// existant → login) soit "crée ton mot de passe" (nouveau compte → register).
// "signup_code" : email NOUVEAU uniquement, AVANT la création du mot de passe (Google et les
// comptes existants n'en ont pas besoin). L'email est vérifié par un code à 6 chiffres tapé à la
// main plutôt qu'un lien, pour qu'un scanner de sécurité (Outlook Safe Links...) ne consomme pas
// le lien avant l'utilisateur. Aucun compte n'existe tant que le code n'est pas validé.
type Step = "email" | "login" | "register" | "signup_code" | "forgot" | "reset_code" | "reset_done" | "done";
type DoneKind = "google" | "login" | "verified";

const RESEND_COOLDOWN_SECONDS = 30;

// Sur téléphone, aller lire le code dans l'app email peut faire recharger l'onglet : l'adresse et l'étape du code sont
// gardées le temps de validité du code (10 min), pour revenir au même écran au lieu de tout recommencer.
const PENDING_KEY = "makony:inscription";
const PENDING_TTL_MS = 10 * 60 * 1000;

function readPendingEmail(): string | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null") as { email?: unknown; at?: unknown } | null;
    return saved && typeof saved.email === "string" && typeof saved.at === "number" && Date.now() - saved.at < PENDING_TTL_MS ? saved.email : null;
  } catch {
    return null;
  }
}

function savePendingEmail(email: string | null): void {
  try {
    if (email) sessionStorage.setItem(PENDING_KEY, JSON.stringify({ email, at: Date.now() }));
    else sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Stockage indisponible : la personne ressaisit son email, sans autre conséquence.
  }
}
// Au singulier, à cause de « aucun ».
const AUTH_WORDS = ["appel d'offres", "marché public", "appel à projets"];

const DONE_MESSAGES: Record<DoneKind, string> = {
  google: "Ton compte Google est connecté. Tu peux naviguer librement.",
  login: "Content de te revoir. Tu peux naviguer librement.",
  verified: "Ton compte est créé et ton adresse email est vérifiée : tu peux maintenant activer tes alertes.",
};

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-white px-4 py-3 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-soft/60 focus:border-lime focus:ring-4 focus:ring-lime/20";

const SUBMIT_CLASS =
  "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

// Sur mobile, autoFocus fait surgir le clavier dès l'arrivée et masque la moitié de la page.
const IS_DESKTOP = typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;

// Étape d'une création de compte (email → code → mot de passe) : la petite barre verte au-dessus du titre
// devient 3 segments, dont les n premiers sont remplis (pas d'étiquette au-dessus du titre, choix de Kevin).
function StepCount({ n, label }: { n: number; label: string }) {
  return (
    <div className="flex gap-1.5" role="img" aria-label={`Étape ${n} sur 3 : ${label}`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={`h-1 w-10 rounded-full ${i <= n ? "bg-lime" : "bg-line"}`} />
      ))}
    </div>
  );
}

function ErrorMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {message}
    </p>
  );
}

export default function InscriptionPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(() => (readPendingEmail() ? "signup_code" : "email"));
  const [email, setEmail] = useState(() => readPendingEmail() ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  // Ticket remis par verifySignupCode : preuve que l'email a été vérifié, exigée à la création du compte.
  const [ticket, setTicket] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [doneKind, setDoneKind] = useState<DoneKind>("login");
  const [sourceCount, setSourceCount] = useState<number | null>(null);

  useEffect(() => {
    fetchSourceCount().then(setSourceCount).catch(() => setSourceCount(null));
  }, []);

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
      if (exists) {
        setStep("login");
      } else {
        // Email nouveau : on vérifie qu'il est bien à l'utilisateur avant de lui laisser
        // choisir un mot de passe.
        await sendSignupCode(email);
        savePendingEmail(email);
        setCode("");
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        setStep("signup_code");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  // Bouton du site qui précise l'espace (?espace=emetteur…) : gardé pour l'écran qui suit la création du compte.
  useEffect(() => {
    captureSpaceFromUrl();
  }, []);

  // Déjà connecté (autre onglet, retour sur le site) : inutile de redemander l'email, on va directement à l'espace.
  useEffect(() => {
    if (!hasSessionHint()) return;
    let cancelled = false;
    fetchMyProfile()
      .then((profile) => {
        if (!cancelled && profile) navigate(profile.profileCompleted && profile.companyReady ? "/app" : "/profil", { replace: true });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Après une connexion ou une création de compte réussie : un profil pas encore rempli mène au formulaire
  // (/profil), un profil rempli à l'espace connecté (/app) ; l'écran de confirmation ne sert que de repli. Si la lecture du profil échoue, on ne bloque
  // pas l'utilisateur : le formulaire lui sera proposé à sa prochaine connexion.
  async function finishAuth(kind: DoneKind) {
    setDoneKind(kind);
    try {
      const profile = await fetchMyProfile();
      if (profile) {
        // Profil rempli : retour à la page qui avait demandé la connexion (ex. /abonnement), sinon l'espace.
        // Profil à remplir : le formulaire d'abord ; la destination mémorisée reste disponible ensuite.
        navigate(profile.profileCompleted && profile.companyReady ? (takeNext() ?? "/app") : "/profil", { replace: true });
        return;
      }
    } catch {
      // repli : écran de confirmation
    }
    setStep("done");
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (step === "login") {
        await loginUser(email, password);
        await finishAuth("login");
      } else {
        await registerUser(email, password, ticket);
        setTicket("");
        await finishAuth("verified");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await forgotPassword(email);
      setCode("");
      setPassword("");
      setShowPassword(false);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setStep("reset_code");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  // Réinitialisation par code (28/09/2026) : le code reçu par email + le nouveau mot de passe
  // dans le même écran, sans lien à ouvrir.
  async function handleResetSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await resetPassword(email, code, password);
      setPassword("");
      setCode("");
      setStep("reset_done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendResetCode() {
    setError(null);
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
    try {
      await forgotPassword(email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    }
  }

  async function handleVerifyCodeSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      setTicket(await verifySignupCode(email, code));
      savePendingEmail(null);
      setPassword("");
      setShowPassword(false);
      setStep("register");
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
      await sendSignupCode(email);
      savePendingEmail(email);
      setCode("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    }
  }

  async function handleGoogleSuccess() {
    await finishAuth("google");
  }

  // "Retour" (en haut à droite) : depuis l'étape mot de passe on revient à l'email ; depuis
  // l'étape email on remonte dans l'historique, ou vers l'accueil si la page a été ouverte
  // directement (aucune page précédente dans l'onglet).
  function handleBack() {
    if (step === "forgot") {
      setError(null);
      setStep("login");
    } else if (step === "reset_code") {
      setError(null);
      setStep("forgot");
    } else if (step === "login" || step === "register" || step === "signup_code" || step === "reset_done") {
      backToEmail();
    } else if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = "/";
    }
  }

  function backToEmail() {
    savePendingEmail(null);
    setStep("email");
    setTicket("");
    setPassword("");
    setShowPassword(false);
    setError(null);
  }

  return (
    <div className="flex min-h-screen">
      <div className="relative hidden w-1/2 lg:block">
        <img src={authConakry} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-darker via-darker/60 to-darker/30" />
        <a href={siteHref("/")} className="absolute left-12 top-10" aria-label="AOMakity, retour au site">
          <img src="/brand/logo-blanc.png" alt="AOMakity" width={150} height={30} className="h-7 w-auto" />
        </a>
        <div className="absolute bottom-12 left-12 right-12">
          <p className="font-head text-[2rem] font-bold leading-tight text-white">
            Ne rate plus aucun <RotatingWord reserve words={AUTH_WORDS} className="italic text-lime-2" /> en Guinée
          </p>
          <ul className="mt-7 space-y-3 text-[15px] text-white/85">
            <li className="flex items-center gap-3">
              <Layers className="h-5 w-5 shrink-0 text-lime-2" aria-hidden="true" />
              {sourceCount ? `Les avis de ${sourceCount} sources réunis au même endroit` : "Les avis de nombreuses sources réunis au même endroit"}
            </li>
            <li className="flex items-center gap-3">
              <Sparkles className="h-5 w-5 shrink-0 text-lime-2" aria-hidden="true" />
              Un résumé clair de chaque avis, écrit par l'IA
            </li>
            <li className="flex items-center gap-3">
              <Bell className="h-5 w-5 shrink-0 text-lime-2" aria-hidden="true" />
              Gratuit pour chercher et lire, alertes avec Nakry et Nimba
            </li>
          </ul>
        </div>
      </div>

      <div className="flex w-full flex-col lg:w-1/2">
        {/* Sur mobile : une barre sombre avec le logo, comme le site, au lieu d'une photo qui prend de la place. */}
        <div className="flex h-16 items-center bg-darker px-6 lg:hidden">
          <a href={siteHref("/")} aria-label="AOMakity, retour au site">
            <img src="/brand/logo-blanc.png" alt="AOMakity" width={130} height={26} className="h-6 w-auto" />
          </a>
        </div>

        <main className="relative flex flex-1 items-start justify-center px-6 pb-12 pt-20 sm:py-16 lg:items-center">
          {step !== "done" && (
            <button
              type="button"
              onClick={handleBack}
              className="absolute left-6 top-6 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Retour
            </button>
          )}

          <div key={step} className="animate-step-in w-full max-w-sm">
            {step === "done" && (
              <div className="text-center">
                <CircleCheck className="mx-auto h-12 w-12 text-lime" aria-hidden="true" />
                <h1 className="mt-5 font-head text-2xl font-bold text-ink">C'est fait !</h1>
                <p className="mt-3 text-ink-soft">{DONE_MESSAGES[doneKind]}</p>
                <Button href="/" className="mt-8">
                  Explorer les appels d'offres
                </Button>
              </div>
            )}

            {step === "email" && (
              <>
                <div className="h-1 w-10 rounded-full bg-lime" aria-hidden="true" />
                <h1 className="mt-5 font-head text-3xl font-bold leading-tight text-ink">Bienvenue sur AOMakity</h1>
                <p className="mt-3 text-[17px] leading-relaxed text-ink-soft">
                  Entre ton email : si tu as déjà un compte, on te connecte. Sinon, on le crée en deux minutes.
                </p>

                <form onSubmit={handleEmailSubmit} className="mt-8 space-y-4">
                  <div>
                    <label htmlFor="email" className="text-sm font-semibold text-ink">
                      Email
                    </label>
                    <div className="relative mt-1.5">
                      <Mail
                        className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-soft"
                        aria-hidden="true"
                      />
                      <input
                        id="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        required
                        autoFocus={IS_DESKTOP}
                        placeholder="nom@exemple.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={`${INPUT_CLASS} pl-11`}
                      />
                    </div>
                  </div>

                  <ErrorMessage message={error} />

                  <button type="submit" disabled={loading || email.trim() === ""} className={SUBMIT_CLASS}>
                    {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {loading ? "Vérification" : "Continuer"}
                  </button>
                </form>

                <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wide text-ink-soft">
                  <span className="h-px flex-1 bg-line" />
                  ou
                  <span className="h-px flex-1 bg-line" />
                </div>

                <GoogleSignInButton onSuccess={handleGoogleSuccess} onError={setError} />

                <p className="mt-8 text-center text-[13px] leading-relaxed text-ink-soft">
                  En cliquant sur Continuer ou en te connectant avec Google, tu acceptes les{" "}
                  <a
                    href="/conditions"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-2 hover:text-lime"
                  >
                    conditions d'utilisation
                  </a>{" "}
                  d'AOMakity. Consulte aussi nos{" "}
                  <a
                    href="/mentions-legales"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-2 hover:text-lime"
                  >
                    mentions légales
                  </a>
                  .
                </p>

              </>
            )}

            {step === "signup_code" && (
              <>
                <StepCount n={2} label="Vérification" />
                <h1 className="mt-5 font-head text-3xl font-bold leading-tight text-ink">Vérifie ton adresse email</h1>
                <p className="mt-3 text-[17px] leading-relaxed text-ink-soft">
                  On a envoyé un code à 6 chiffres à <span className="font-semibold text-ink">{email}</span>. Pense à
                  regarder tes courriers indésirables.
                </p>

                <form onSubmit={handleVerifyCodeSubmit} className="mt-8 space-y-4">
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
                      autoFocus={IS_DESKTOP}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className={`${INPUT_CLASS} mt-1.5 text-center text-lg font-semibold tracking-[0.5em]`}
                    />
                  </div>

                  <ErrorMessage message={error} />

                  <button type="submit" disabled={loading || code.length !== 6} className={SUBMIT_CLASS}>
                    {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {loading ? "Vérification" : "Vérifier"}
                  </button>

                  <button
                    type="button"
                    onClick={handleResendCode}
                    disabled={resendCooldown > 0}
                    className="inline-flex w-full cursor-pointer items-center justify-center text-center text-sm font-semibold text-ink-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {resendCooldown > 0 ? `Renvoyer le code dans ${resendCooldown} s` : "Renvoyer le code"}
                  </button>
                </form>
              </>
            )}

            {step === "forgot" && (
              <>
                <div className="h-1 w-10 rounded-full bg-lime" aria-hidden="true" />
                <h1 className="mt-5 font-head text-3xl font-bold leading-tight text-ink">Mot de passe oublié ?</h1>
                <p className="mt-3 text-[17px] leading-relaxed text-ink-soft">
                  Pas de souci. On t'envoie un code à 6 chiffres pour choisir un nouveau mot de passe.
                </p>

                <form onSubmit={handleForgotSubmit} className="mt-8 space-y-4">
                  <div>
                    <label htmlFor="forgot-email" className="text-sm font-semibold text-ink">
                      Email
                    </label>
                    <div className="relative mt-1.5">
                      <Mail
                        className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-soft"
                        aria-hidden="true"
                      />
                      <input
                        id="forgot-email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        required
                        autoFocus={IS_DESKTOP}
                        placeholder="nom@exemple.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={`${INPUT_CLASS} pl-11`}
                      />
                    </div>
                  </div>

                  <ErrorMessage message={error} />

                  <button type="submit" disabled={loading || email.trim() === ""} className={SUBMIT_CLASS}>
                    {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {loading ? "Envoi" : "Envoyer le code"}
                  </button>
                </form>
              </>
            )}

            {step === "reset_code" && (
              <>
                <div className="h-1 w-10 rounded-full bg-lime" aria-hidden="true" />
                <h1 className="mt-5 font-head text-3xl font-bold leading-tight text-ink">Entre ton code</h1>
                <p className="mt-3 text-[17px] leading-relaxed text-ink-soft">
                  Si un compte existe pour <span className="font-semibold text-ink">{email}</span>, un code à 6 chiffres
                  vient d'être envoyé. Il est valable 10 minutes. Pense à regarder tes courriers indésirables.
                </p>

                <form onSubmit={handleResetSubmit} className="mt-8 space-y-4">
                  <div>
                    <label htmlFor="reset-code" className="text-sm font-semibold text-ink">
                      Code à 6 chiffres
                    </label>
                    <input
                      id="reset-code"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="one-time-code"
                      required
                      autoFocus={IS_DESKTOP}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className={`${INPUT_CLASS} mt-1.5 text-center text-lg font-semibold tracking-[0.5em]`}
                    />
                  </div>

                  <div>
                    <label htmlFor="reset-password" className="text-sm font-semibold text-ink">
                      Nouveau mot de passe
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="reset-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={`${INPUT_CLASS} pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                        className="absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-ink-soft hover:bg-line hover:text-ink"
                      >
                        {showPassword ? (
                          <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                        ) : (
                          <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs text-ink-soft">8 caractères minimum.</p>
                  </div>

                  <ErrorMessage message={error} />

                  <button
                    type="submit"
                    disabled={loading || code.length !== 6 || password.length < 8}
                    className={SUBMIT_CLASS}
                  >
                    {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {loading ? "Enregistrement" : "Changer mon mot de passe"}
                  </button>

                  <button
                    type="button"
                    onClick={handleResendResetCode}
                    disabled={resendCooldown > 0}
                    className="inline-flex w-full cursor-pointer items-center justify-center text-center text-sm font-semibold text-ink-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {resendCooldown > 0 ? `Renvoyer le code dans ${resendCooldown} s` : "Renvoyer le code"}
                  </button>
                </form>
              </>
            )}

            {step === "reset_done" && (
              <div className="text-center">
                <CircleCheck className="mx-auto h-12 w-12 text-lime" aria-hidden="true" />
                <h1 className="mt-5 font-head text-2xl font-bold text-ink">Mot de passe changé</h1>
                <p className="mt-3 text-ink-soft">Tu peux maintenant te connecter avec ton nouveau mot de passe.</p>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep("login");
                  }}
                  className={`${SUBMIT_CLASS} mt-8`}
                >
                  Se connecter
                </button>
              </div>
            )}

            {(step === "login" || step === "register") && (
              <>
                {step === "register" ? (
                  <StepCount n={3} label="Mot de passe" />
                ) : (
                  <div className="h-1 w-10 rounded-full bg-lime" aria-hidden="true" />
                )}
                <h1 className="mt-5 font-head text-3xl font-bold leading-tight text-ink">
                  {step === "login" ? "Content de te revoir" : "Crée ton mot de passe"}
                </h1>

                <div className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-white py-1.5 pl-4 pr-2 text-sm text-ink">
                  <span className="truncate">{email}</span>
                  <button
                    type="button"
                    onClick={backToEmail}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-ink-soft hover:bg-line hover:text-ink"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Modifier
                  </button>
                </div>

                <form onSubmit={handlePasswordSubmit} className="mt-8 space-y-4">
                  <div>
                    <label htmlFor="password" className="text-sm font-semibold text-ink">
                      Mot de passe
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={step === "register" ? "new-password" : "current-password"}
                        required
                        autoFocus={IS_DESKTOP}
                        minLength={step === "register" ? 8 : undefined}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={`${INPUT_CLASS} pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                        className="absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-ink-soft hover:bg-line hover:text-ink"
                      >
                        {showPassword ? (
                          <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                        ) : (
                          <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {step === "register" && <p className="mt-1.5 text-xs text-ink-soft">8 caractères minimum.</p>}
                    {step === "login" && (
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setStep("forgot");
                        }}
                        className="mt-2 cursor-pointer text-sm font-semibold text-ink-soft underline decoration-lime decoration-2 underline-offset-2 hover:text-ink"
                      >
                        Mot de passe oublié ?
                      </button>
                    )}
                  </div>

                  <ErrorMessage message={error} />

                  <button type="submit" disabled={loading || password === ""} className={SUBMIT_CLASS}>
                    {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {loading ? "Chargement" : step === "login" ? "Se connecter" : "Créer mon compte"}
                  </button>

                  <button
                    type="button"
                    onClick={backToEmail}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 text-center text-sm font-semibold text-ink-soft hover:text-ink"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Utiliser un autre email
                  </button>
                </form>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
