import { useState, type FormEvent } from "react";
import authConakry from "../assets/auth-conakry.webp";
import Button from "../components/Button";
import GoogleSignInButton from "../components/GoogleSignInButton";
import { checkEmailExists, loginUser, registerUser } from "../lib/api";

// Flux "un seul champ email, l'app décide" (demandé par Kevin) : étape 1 = email seul,
// on interroge check-email, puis étape 2 affiche soit "entre ton mot de passe" (compte
// existant → login) soit "crée ton mot de passe" (nouveau compte → register).
type Step = "email" | "login" | "register" | "done";

export default function InscriptionPage() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      } else {
        await registerUser(email, password);
      }
      setStep("done");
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
        <main className="flex flex-1 items-center justify-center px-6 py-16">
          <div className="w-full max-w-sm">
            {step === "done" && (
            <div className="text-center">
              <h1 className="font-head text-2xl font-bold text-ink">C'est fait !</h1>
              <p className="mt-3 text-ink-soft">
                Si tu viens de créer ton compte, vérifie ta boîte mail pour activer les
                alertes. En attendant, tu peux déjà naviguer librement.
              </p>
              <Button href="/" className="mt-6">
                Retour à l'accueil
              </Button>
            </div>
          )}

          {step === "email" && (
            <>
              <h1 className="font-head text-2xl font-bold text-ink">Bienvenue sur Makony</h1>
              <p className="mt-2 text-ink-soft">
                Accède aux appels d'offres de Guinée, gratuitement et sans carte bancaire.
              </p>

              <div className="mt-8">
                <GoogleSignInButton onSuccess={handleGoogleSuccess} onError={setError} />
              </div>

              <div className="my-6 flex items-center gap-3 text-xs text-ink-soft">
                <span className="h-px flex-1 bg-line" />
                ou
                <span className="h-px flex-1 bg-line" />
              </div>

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
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full rounded border border-line px-4 py-2.5 text-[15px] text-ink outline-none focus:border-lime"
                  />
                </div>

                {error && <p className="text-sm text-red-600">{error}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full cursor-pointer items-center justify-center rounded bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? "Vérification..." : "Continuer"}
                </button>
              </form>

              <p className="mt-6 text-center text-xs leading-relaxed text-ink-soft">
                En cliquant sur Continuer ou en te connectant avec Google, tu acceptes les{" "}
                <a href="/conditions" target="_blank" rel="noreferrer" className="font-semibold underline hover:text-ink">
                  conditions d'utilisation
                </a>{" "}
                de Makony.
              </p>
            </>
          )}

          {(step === "login" || step === "register") && (
            <>
              <h1 className="font-head text-2xl font-bold text-ink">
                {step === "login" ? "Content de te revoir" : "Crée ton mot de passe"}
              </h1>
              <p className="mt-2 text-ink-soft">{email}</p>

              <form onSubmit={handlePasswordSubmit} className="mt-8 space-y-4">
                <div>
                  <label htmlFor="password" className="text-sm font-semibold text-ink">
                    Mot de passe
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    autoFocus
                    minLength={step === "register" ? 8 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1.5 w-full rounded border border-line px-4 py-2.5 text-[15px] text-ink outline-none focus:border-lime"
                  />
                  {step === "register" && <p className="mt-1.5 text-xs text-ink-soft">8 caractères minimum.</p>}
                </div>

                {error && <p className="text-sm text-red-600">{error}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full cursor-pointer items-center justify-center rounded bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? "Chargement..." : step === "login" ? "Se connecter" : "Créer mon compte"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setPassword("");
                    setError(null);
                  }}
                  className="w-full cursor-pointer text-center text-sm font-semibold text-ink-soft hover:text-ink"
                >
                  ← Utiliser un autre email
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
