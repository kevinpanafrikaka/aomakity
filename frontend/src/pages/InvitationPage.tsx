import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, LoaderCircle, Users } from "lucide-react";
import { TeamApiError, acceptInvitation, fetchInvitation, fetchMyProfile, logoutUser, rememberNext, type InvitationPreview } from "../lib/api";

// Page du lien reçu par email (13/10/2026). Le lien seul ne rejoint rien : il faut être connecté avec l'adresse
// invitée et cliquer sur « Accepter ». Pas de compte ? On passe par l'inscription, qui ramène ici ensuite.
type Step = "loading" | "invalid" | "ready" | "accepting" | "done";

export default function InvitationPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [step, setStep] = useState<Step>("loading");
  const [invitation, setInvitation] = useState<InvitationPreview | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [wrongAccount, setWrongAccount] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [preview, profile] = await Promise.all([fetchInvitation(token), fetchMyProfile().catch(() => null)]);
        if (cancelled) return;
        setInvitation(preview);
        setSignedIn(profile !== null);
        setStep("ready");
      } catch (e) {
        if (cancelled) return;
        setMessage(e instanceof Error ? e.message : "Cette invitation n'est pas valable.");
        setStep("invalid");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  function goAuth() {
    rememberNext(`/equipe/invitation?token=${encodeURIComponent(token)}`);
    navigate("/inscription");
  }

  async function accept() {
    setStep("accepting");
    setMessage(null);
    try {
      await acceptInvitation({ token });
      setStep("done");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Impossible d'accepter l'invitation.");
      setWrongAccount(e instanceof TeamApiError && e.code === "wrong_account");
      setStep("ready");
    }
  }

  async function switchAccount() {
    await logoutUser().catch(() => undefined);
    goAuth();
  }

  const button = "inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg px-6 text-sm font-bold sm:w-auto";
  return (
    <div className="min-h-screen bg-[#f7f9f5]">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-xl items-center px-5">
          <a href="/" className="inline-flex min-h-11 shrink-0 items-center">
            <img src="/brand/logo-sombre.png" alt="AOMakity" width={150} height={30} className="h-7 w-auto" />
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-5 pb-20 pt-10">
        <div className="rounded-xl border border-line bg-white p-6 text-center sm:p-8">
          {step === "loading" && <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-lime" aria-label="Chargement" />}

          {step === "invalid" && (
            <>
              <h1 className="font-head text-2xl font-bold text-ink">Cette invitation ne fonctionne pas</h1>
              <p className="mt-2 text-ink-soft">{message}</p>
              <a href="/app" className={`${button} mt-6 bg-lime text-darker hover:opacity-90`}>Ouvrir AOMakity</a>
            </>
          )}

          {(step === "ready" || step === "accepting") && invitation && (
            <>
              <Users className="mx-auto h-9 w-9 text-lime" aria-hidden="true" />
              <h1 className="mt-3 font-head text-2xl font-bold text-ink">Tu es invité(e) à rejoindre une équipe</h1>
              <p className="mt-2 text-ink-soft">
                <strong className="text-ink">{invitation.adminName}</strong> t'invite dans l'équipe de <strong className="text-ink">{invitation.companyName ?? "son entreprise"}</strong>.
                Tu bénéficieras de son forfait <strong className="text-ink">{invitation.planLabel}</strong> tant que son abonnement est actif.
              </p>
              <p className="mt-2 text-sm text-ink-soft">Invitation destinée à <strong className="text-ink">{invitation.emailMasked}</strong>.</p>

              {message && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-left text-sm text-red-700">{message}</p>}

              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                {signedIn ? (
                  wrongAccount ? (
                    <button type="button" onClick={switchAccount} className={`${button} bg-lime text-darker hover:opacity-90`}>
                      Me connecter avec la bonne adresse
                    </button>
                  ) : (
                    <button type="button" onClick={accept} disabled={step === "accepting"} className={`${button} bg-lime text-darker hover:opacity-90 disabled:opacity-60`}>
                      {step === "accepting" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-label="Chargement" /> : "Accepter l'invitation"}
                    </button>
                  )
                ) : (
                  <button type="button" onClick={goAuth} className={`${button} bg-lime text-darker hover:opacity-90`}>
                    Me connecter ou créer mon compte
                  </button>
                )}
              </div>
              {!signedIn && <p className="mt-3 text-xs text-ink-soft">Utilise l'adresse {invitation.emailMasked} : c'est elle qui est invitée.</p>}
            </>
          )}

          {step === "done" && (
            <>
              <CheckCircle2 className="mx-auto h-9 w-9 text-lime" aria-hidden="true" />
              <h1 className="mt-3 font-head text-2xl font-bold text-ink">Bienvenue dans l'équipe</h1>
              <p className="mt-2 text-ink-soft">Ton forfait est actif. Tu peux retrouver ton équipe à tout moment dans « Mon équipe ».</p>
              <a href="/app/equipe" className={`${button} mt-6 bg-lime text-darker hover:opacity-90`}>Voir mon équipe</a>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
