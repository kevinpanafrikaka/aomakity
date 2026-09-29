import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import Button from "../components/Button";
import PasswordInput from "../components/PasswordInput";
import { resetPassword } from "../lib/api";

// Page cible du lien envoyé par forgot-password.ts (workers/auth) :
// FRONTEND_URL/reinitialiser-mot-de-passe?token=... — le endpoint POST /api/auth/reset-password
// est déjà construit et testé côté backend, cette page ne fait que l'appeler.
type Step = "form" | "done";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("form");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    if (!token) return;
    setLoading(true);
    try {
      await resetPassword(token, password);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink">
          Makony<span className="text-lime">.</span>
        </a>

        {!token && (
          <div className="mt-8 text-center">
            <h1 className="font-head text-2xl font-bold text-ink">Lien invalide</h1>
            <p className="mt-3 text-ink-soft">
              Ce lien de réinitialisation est invalide ou incomplet. Redemande-en un depuis la page de connexion.
            </p>
            <Button href="/inscription" className="mt-6">
              Retour à la connexion
            </Button>
          </div>
        )}

        {token && step === "form" && (
          <>
            <h1 className="mt-8 font-head text-2xl font-bold text-ink">Choisis un nouveau mot de passe</h1>

            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <PasswordInput
                id="new-password"
                label="Nouveau mot de passe"
                value={password}
                onChange={setPassword}
                autoComplete="new-password"
                minLength={8}
                helperText="8 caractères minimum."
                autoFocus
                errorId={error ? "form-error" : undefined}
              />
              <PasswordInput
                id="confirm-password"
                label="Confirme le mot de passe"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
                minLength={8}
                errorId={error ? "form-error" : undefined}
              />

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
                {loading ? "Enregistrement..." : "Valider le nouveau mot de passe"}
              </button>
            </form>
          </>
        )}

        {token && step === "done" && (
          <div className="mt-8 text-center">
            <h1 className="font-head text-2xl font-bold text-ink">Mot de passe changé</h1>
            <p className="mt-3 text-ink-soft">Tu peux maintenant te connecter avec ton nouveau mot de passe.</p>
            <Button href="/inscription" className="mt-6">
              Se connecter
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
