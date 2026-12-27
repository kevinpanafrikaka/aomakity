import { useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, Check, Globe, LoaderCircle, Mail, Rocket, ShieldCheck, XCircle } from "lucide-react";
import { INPUT_CLASS } from "../components/OrganisationFields";
import { fetchMyProfile, fetchOrganisation } from "../lib/api";
import {
  ISSUER_KINDS,
  IssuerApiError,
  createIssuerOrg,
  fetchIssuerOrg,
  type IssuerKind,
  type IssuerOrg,
} from "../lib/issuer";

// Espace émetteur (26/12/2026) : enregistrer l'organisation émettrice, puis voir où en est sa vérification.
// La vérification elle-même se fait dans « Mon entreprise » (27/12/2026, décision de Kevin) : un site web et une adresse
// email du même domaine, confirmée par un code. Dès que l'entreprise est vérifiée, le worker issuer approuve
// l'organisation émettrice. Pas de document ni d'examen manuel. Adresse : /app/emetteur.

type View = "loading" | "register" | "status";

const PRIMARY =
  "inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100";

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

const kindFromNature = (nature: string): IssuerKind => (nature === "public" ? "public" : nature === "ong" ? "ong" : "prive");

export default function EmetteurPage() {
  const [view, setView] = useState<View>("loading");
  const [org, setOrg] = useState<IssuerOrg | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Enregistrement
  const [reg, setReg] = useState({ name: "", kind: "prive" as IssuerKind, email: "", website: "", city: "" });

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
              <Field id="org-site" label="Site web" hint="Celui de « Mon entreprise » : il sert à la vérification.">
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

      {/* 2. État de l'organisation émettrice */}
      {view === "status" && org && (
        <>
          {org.status === "approved" && (
            <Card>
              <Title icon={BadgeCheck}>{org.name} est vérifiée</Title>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                Ton entreprise a prouvé qu'elle contrôle son site web. Tu pourras publier tes appels d'offres dès l'ouverture de la publication.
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

          {(org.status === "suspended" || org.status === "rejected") && (
            <Card>
              <Title icon={XCircle}>Publication suspendue</Title>
              <p className="mt-3 text-sm text-ink-soft">{org.reviewNote ?? "Écris à contact@aomakity.com pour en savoir plus."}</p>
            </Card>
          )}

          {org.status === "pending" && (
            <Card>
              <Title icon={ShieldCheck}>Vérifie ton entreprise</Title>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                Pour publier sur AOMakity, ton entreprise doit être vérifiée. Il te faut deux choses :
              </p>
              <ul className="mt-4 space-y-2 text-sm text-ink">
                <li className="flex items-start gap-2">
                  <Globe className="mt-0.5 h-4 w-4 shrink-0 text-[#4F7A22]" aria-hidden="true" />
                  <span>
                    <span className="font-semibold">Un site web</span> à ton nom, par exemple ton-entreprise.com.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#4F7A22]" aria-hidden="true" />
                  <span>
                    <span className="font-semibold">Une adresse email sur ce site</span>, par exemple contact@ton-entreprise.com. Tu y
                    recevras un code à 6 chiffres.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4F7A22]" aria-hidden="true" />
                  <span>C'est immédiat : pas de document à envoyer, pas d'attente.</span>
                </li>
              </ul>
              <a href="/app/organisation#verification" className={`${PRIMARY} mt-6`}>
                Vérifier mon entreprise
              </a>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
