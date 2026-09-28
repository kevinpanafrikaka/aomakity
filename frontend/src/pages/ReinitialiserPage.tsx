import { useState, type FormEvent } from "react";
import { CircleCheck, Eye, EyeOff, LoaderCircle, TriangleAlert } from "lucide-react";
import { resetPassword } from "../lib/api";

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-white px-4 py-3 pr-12 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-soft/60 focus:border-lime focus:ring-4 focus:ring-lime/20";

// Page ouverte depuis le lien reçu par email (/reinitialiser?token=...). Le jeton est à usage
// unique, valable 1 heure ; toute session déjà ouverte est fermée côté serveur au changement.
export default function ReinitialiserPage() {
  const token = new URLSearchParams(window.location.search).get("token");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setLoading(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="animate-step-in w-full max-w-sm">
        {!token && (
          <div className="text-center">
            <TriangleAlert className="mx-auto h-12 w-12 text-ink-soft" aria-hidden="true" />
            <h1 className="mt-5 font-head text-2xl font-bold text-ink">Lien invalide</h1>
            <p className="mt-3 text-ink-soft">Ce lien de réinitialisation est incomplet. Redemande un nouveau lien.</p>
            <a
              href="/inscription"
              className="mt-8 inline-flex items-center justify-center rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink hover:bg-[#9ccc65]"
            >
              Retour à la connexion
            </a>
          </div>
        )}

        {token && done && (
          <div className="text-center">
            <CircleCheck className="mx-auto h-12 w-12 text-lime" aria-hidden="true" />
            <h1 className="mt-5 font-head text-2xl font-bold text-ink">Mot de passe changé</h1>
            <p className="mt-3 text-ink-soft">Tu peux maintenant te connecter avec ton nouveau mot de passe.</p>
            <a
              href="/inscription"
              className="mt-8 inline-flex items-center justify-center rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink hover:bg-[#9ccc65]"
            >
              Se connecter
            </a>
          </div>
        )}

        {token && !done && (
          <>
            <div className="h-1 w-10 rounded-full bg-lime" aria-hidden="true" />
            <h1 className="mt-5 font-head text-3xl font-bold leading-tight text-ink">Nouveau mot de passe</h1>
            <p className="mt-3 text-[17px] leading-relaxed text-ink-soft">
              Choisis un mot de passe que tu n'utilises nulle part ailleurs.
            </p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <div>
                <label htmlFor="new-password" className="text-sm font-semibold text-ink">
                  Nouveau mot de passe
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={INPUT_CLASS}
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

              {error && (
                <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || password.length < 8}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100"
              >
                {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {loading ? "Enregistrement" : "Changer mon mot de passe"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
