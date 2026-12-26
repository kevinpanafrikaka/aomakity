import { useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, Clock, LoaderCircle, Mail, Rocket, ShieldCheck, XCircle } from "lucide-react";
import { INPUT_CLASS } from "../components/OrganisationFields";
import { fetchMyProfile, fetchOrganisation } from "../lib/api";
import {
  ISSUER_KINDS,
  IssuerApiError,
  confirmIssuerCode,
  createIssuerOrg,
  fetchIssuerOrg,
  sendIssuerEmailCode,
  type IssuerKind,
  type IssuerOrg,
} from "../lib/issuer";

// Espace émetteur, étape 2 (26/12/2026, décisions de Kevin) : enregistrer l'organisation émettrice puis la faire vérifier
// par un code envoyé à une adresse professionnelle : validation immédiate si l'adresse est sur le domaine du site officiel,
// examen manuel sinon (24 h ouvrées). La voie « documents » a été retirée le même jour. Adresse : /app/emetteur.

type View = "loading" | "register" | "status" | "code";

const PRIMARY =
  "inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100";
const LINK = "cursor-pointer text-sm font-semibold text-[#4F7A22] underline-offset-2 hover:underline";

function Card({ children }: { children: React.ReactNode }) {
  return <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-7">{children}</section>;
}

function Alert({ children, tone = "error" }: { children: React.ReactNode; tone?: "error" | "info" }) {
  const cls = tone === "error" ? "border-red-200 bg-red-50 text-red-700" : "border-lime/40 bg-lime/10 text-ink";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`rounded-md border px-3 py-2 text-sm ${cls}`}>
      {children}
    </p>
  );
}

function Title({ icon: Icon, children }: { icon: typeof Mail; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-lime/15 ring-1 ring-lime/30">
        <Icon className="h-5 w-5 text-[#4F7A22]" aria-hidden="true" />
      </span>
      <h1 className="font-head text-[24px] font-bold leading-tight text-ink sm:text-[26px]">{children}</h1>
    </div>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

const hostOf = (website: string | null) => {
  if (!website) return null;
  try {
    return new URL(website).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
};

const kindFromNature = (nature: string): IssuerKind => (nature === "public" ? "public" : nature === "ong" ? "ong" : "prive");

export default function EmetteurPage() {
  const [view, setView] = useState<View>("loading");
  const [org, setOrg] = useState<IssuerOrg | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Enregistrement
  const [reg, setReg] = useState({ name: "", kind: "prive" as IssuerKind, email: "", website: "", city: "" });
  // Voie email
  const [proEmail, setProEmail] = useState("");
  const [sent, setSent] = useState<{ maskedEmail: string; matchesWebsite: boolean } | null>(null);
  const [code, setCode] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const current = await fetchIssuerOrg();
        if (cancelled) return;
        if (current) {
          setOrg(current);
          setView("status");
          return;
        }
        // Pas encore d'organisation émettrice : on reprend ce qui a été dit à l'inscription.
        const [organisation] = await Promise.all([fetchOrganisation().catch(() => null), fetchMyProfile().catch(() => null)]);
        if (cancelled) return;
        const f = organisation?.form;
        setReg({
          name: f?.name ?? "",
          kind: kindFromNature(f?.nature ?? ""),
          email: f?.proEmail ?? "",
          website: f?.website ?? "",
          city: f?.city ?? "",
        });
        setView("register");
      } catch {
        if (!cancelled) setError("Impossible de charger ton espace émetteur. Recharge la page.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function run(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof IssuerApiError || err instanceof Error ? err.message : "Une erreur est survenue. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  function onRegister(event: FormEvent) {
    event.preventDefault();
    let website = reg.website.trim();
    if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
    void run(async () => {
      const created = await createIssuerOrg({ ...reg, name: reg.name.trim(), email: reg.email.trim(), website, city: reg.city.trim() });
      setOrg(created);
      setView("status");
    });
  }

  function onSendCode(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const result = await sendIssuerEmailCode(proEmail.trim());
      setSent({ maskedEmail: result.maskedEmail, matchesWebsite: result.matchesWebsite });
      setCode("");
      setView("code");
    });
  }

  function onConfirm(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const result = await confirmIssuerCode(code.trim());
      setOrg(result.organisation);
      setView("status");
    });
  }


  const host = hostOf(org?.website ?? null);
  const state = org?.verification.state;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">Espace émetteur</p>

      {error && view === "loading" && <Alert>{error}</Alert>}
      {view === "loading" && !error && (
        <Card>
          <p className="flex items-center gap-2 text-sm text-ink-soft">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> Chargement…
          </p>
        </Card>
      )}

      {/* 1. Enregistrer l'organisation émettrice */}
      {view === "register" && (
        <Card>
          <form onSubmit={onRegister} className="space-y-5" noValidate>
            <Title icon={ShieldCheck}>Ton organisation émettrice</Title>
            <p className="text-sm text-ink-soft">
              Vérifie ces informations : elles apparaîtront sur tes appels d'offres. Ensuite, tu feras vérifier ton organisation.
            </p>
            <Field id="org-name" label="Nom de l'organisation">
              <input id="org-name" className={INPUT_CLASS} value={reg.name} maxLength={160} onChange={(e) => setReg({ ...reg, name: e.target.value })} />
            </Field>
            <Field id="org-kind" label="Type d'organisation">
              <select id="org-kind" className={INPUT_CLASS} value={reg.kind} onChange={(e) => setReg({ ...reg, kind: e.target.value as IssuerKind })}>
                {ISSUER_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="org-email" label="Email de contact" hint="Une adresse de service (achats@…) plutôt que personnelle.">
                <input id="org-email" type="email" autoComplete="email" className={INPUT_CLASS} value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} />
              </Field>
              <Field id="org-site" label="Site officiel (facultatif)" hint="Il permet une vérification immédiate par email.">
                <input id="org-site" inputMode="url" placeholder="https://" className={INPUT_CLASS} value={reg.website} onChange={(e) => setReg({ ...reg, website: e.target.value })} />
              </Field>
            </div>
            <Field id="org-city" label="Ville du siège">
              <input id="org-city" className={INPUT_CLASS} value={reg.city} maxLength={80} onChange={(e) => setReg({ ...reg, city: e.target.value })} />
            </Field>
            {error && <Alert>{error}</Alert>}
            <button type="submit" disabled={busy || reg.name.trim().length < 3 || !reg.email.trim()} className={PRIMARY}>
              {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Continuer
            </button>
          </form>
        </Card>
      )}

      {/* 2. État de la vérification et demande du code */}
      {view === "status" && org && (
        <>
          {state === "verified" && (
            <Card>
              <Title icon={BadgeCheck}>{org.name} est vérifiée</Title>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                {org.verification.method === "email" && org.verification.email
                  ? `Vérifiée grâce à l'adresse ${org.verification.email}.`
                  : "Vérifiée par AOMakity."}{" "}
                Tu pourras publier tes appels d'offres dès l'ouverture de la publication.
              </p>
              <div className="mt-5 flex items-start gap-3 rounded-xl border border-line bg-[#fafbf8] p-4 text-sm text-ink">
                <Rocket className="mt-0.5 h-4 w-4 shrink-0 text-[#4F7A22]" aria-hidden="true" />
                <p>
                  <span className="font-semibold">Prochaine étape :</span> rédiger et publier ton premier appel d'offres. Cet écran arrive très
                  bientôt.
                </p>
              </div>
            </Card>
          )}

          {state === "review" && (
            <Card>
              <Title icon={Clock}>Vérification en cours</Title>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                {org.verification.method === "email"
                  ? `Ton adresse ${org.verification.email ?? ""} est confirmée, mais elle n'est pas sur le domaine du site officiel déclaré. AOMakity vérifie ton organisation à la main.`
                  : ""}{" "}
                Tu recevras la réponse sous 24 h ouvrées.
              </p>
              <p className="mt-3 text-sm text-ink-soft">En attendant, tu pourras préparer tes appels d'offres dès que l'écran de rédaction sera ouvert.</p>
            </Card>
          )}

          {state === "suspended" && (
            <Card>
              <Title icon={XCircle}>Organisation suspendue</Title>
              <p className="mt-3 text-sm text-ink-soft">{org.reviewNote ?? "Écris à contact@aomakity.com pour en savoir plus."}</p>
            </Card>
          )}

          {(state === "todo" || state === "rejected") && (
            <Card>
              <Title icon={ShieldCheck}>Vérifie {org.name}</Title>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                Avant ta première publication, AOMakity vérifie que ton organisation existe et que tu la représentes, grâce à un code
                envoyé à ton adresse professionnelle.
              </p>
              {state === "rejected" && org.reviewNote && (
                <div className="mt-4">
                  <Alert>Ta demande précédente a été refusée : {org.reviewNote}</Alert>
                </div>
              )}
              <form onSubmit={onSendCode} className="mt-5 space-y-4" noValidate>
                <p className="text-sm leading-relaxed text-ink-soft">
                  {host
                    ? `Avec une adresse en @${host}, ton organisation est vérifiée tout de suite. Une autre adresse professionnelle passe par un examen sous 24 h ouvrées.`
                    : "Tu n'as pas déclaré de site officiel : ton adresse sera confirmée par le code, puis AOMakity vérifiera ton organisation sous 24 h ouvrées."}{" "}
                  Les adresses Gmail, Yahoo, Outlook… ne sont pas acceptées.
                </p>
                <Field id="pro-email" label="Ton adresse professionnelle">
                  <input
                    id="pro-email"
                    type="email"
                    autoComplete="email"
                    placeholder={host ? `prenom@${host}` : "prenom@ton-organisation.org"}
                    className={INPUT_CLASS}
                    value={proEmail}
                    onChange={(e) => setProEmail(e.target.value)}
                  />
                </Field>
                {error && <Alert>{error}</Alert>}
                <button type="submit" disabled={busy || !proEmail.includes("@")} className={PRIMARY}>
                  {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Recevoir le code
                </button>
              </form>
            </Card>
          )}
        </>
      )}


      {/* 3. Le code */}
      {view === "code" && sent && (
        <Card>
          <form onSubmit={onConfirm} className="space-y-5" noValidate>
            <Title icon={Mail}>Saisis le code reçu</Title>
            <p className="text-sm text-ink-soft">
              Un code à 6 chiffres a été envoyé à <span className="font-semibold text-ink">{sent.maskedEmail}</span>. Il expire dans 10 minutes.
              Pense à regarder dans les courriers indésirables.
            </p>
            {!sent.matchesWebsite && (
              <Alert tone="info">Cette adresse n'est pas sur le domaine de ton site officiel : après le code, AOMakity vérifiera ton organisation à la main.</Alert>
            )}
            <Field id="code" label="Code">
              <input
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className={`${INPUT_CLASS} text-center font-mono text-2xl tracking-[0.4em]`}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
            </Field>
            {error && <Alert>{error}</Alert>}
            <button type="submit" disabled={busy || code.length !== 6} className={PRIMARY}>
              {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Vérifier
            </button>
            <button type="button" className={LINK} onClick={() => setView("status")}>
              Renvoyer un code ou changer d'adresse
            </button>
          </form>
        </Card>
      )}

    </div>
  );
}
