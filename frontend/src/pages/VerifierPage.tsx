import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Building2, Check, Clock, FileUp, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import verificationImage from "../assets/entreprise/verification.webp";
import FirmBadge from "../components/FirmBadge";
import { INPUT_CLASS } from "../components/OrganisationFields";
import { Frame } from "../lib/embedded";
import {
  ClaimApiError,
  fetchFirm,
  fetchMyPage,
  fetchMyProfile,
  fetchOrganisation,
  lookupCompanies,
  rememberNext,
  startEmailClaim,
  submitDocumentClaim,
  verifyEmailClaim,
  type CompanyMatch,
  type DeclaredCompany,
  type MyPageState,
} from "../lib/api";
import { ORG_TYPES } from "../lib/profileOptions";

// Faire vérifier la Page d'une entreprise (13/10/2026, décisions de Kevin). Deux voies, un seul badge vert :
//  - l'entreprise est dans l'annuaire Telemo : la personne tape l'email enregistré là-bas, puis le code à 6 chiffres reçu ;
//  - sinon : elle envoie son document RCCM, qu'AOMakity examine à la main (jamais publié).
// Adresse : /app/organisation/verifier, avec ?registry=<id annuaire> et/ou ?firm=<id fiche>&slug=<slug> quand on vient d'une fiche.

type Step = "loading" | "choose" | "email" | "code" | "document" | "pending" | "done" | "has-page";

const MAX_DOC_BYTES = 5 * 1024 * 1024;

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

const PRIMARY =
  "inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100";

export default function VerifierPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const registryParam = params.get("registry");
  const firmParam = params.get("firm");
  const slugParam = params.get("slug");

  const [step, setStep] = useState<Step>("loading");
  const [state, setState] = useState<MyPageState | null>(null);
  const [target, setTarget] = useState<{ registry: CompanyMatch | null; firmId: string | null; name: string } | null>(null);
  const [declared, setDeclared] = useState<DeclaredCompany>({ name: "", regNumber: "", nif: "", orgType: "", website: "", city: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // choix de l'entreprise
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<CompanyMatch[]>([]);
  const [searched, setSearched] = useState(false);
  const seq = useRef(0);

  // email puis code
  const [email, setEmail] = useState("");
  const [claimId, setClaimId] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [expiresAt, setExpiresAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [code, setCode] = useState("");
  const [doneSlug, setDoneSlug] = useState<string | null>(null);

  // document
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const profile = await fetchMyProfile();
        if (cancelled) return;
        if (!profile) {
          rememberNext(`/app/organisation/verifier${window.location.search}`);
          navigate("/inscription", { replace: true });
          return;
        }
        const [mine, org] = await Promise.all([fetchMyPage(), fetchOrganisation().catch(() => null)]);
        if (cancelled) return;
        setState(mine);
        if (org?.complete) {
          const f = org.form;
          setDeclared({ name: f.name, regNumber: f.registrationNumber, nif: f.nif, orgType: f.orgType, website: f.website, city: f.city });
          setQuery(f.registrationNumber || f.name);
        }

        if (mine.page) return setStep("has-page");
        if (mine.claim?.status === "pending_review") return setStep("pending");

        // Arrivée depuis une fiche : l'entreprise visée est déjà connue.
        if (registryParam) {
          const key = registryParam.replace(/^telemo:/, "");
          const [found] = await lookupCompanies(key);
          if (cancelled) return;
          if (found && found.id === registryParam) {
            setTarget({ registry: found, firmId: firmParam, name: found.name });
            setDeclared((d) => ({ ...d, name: d.name || found.name, regNumber: d.regNumber || found.regNumber }));
            return setStep(found.claimed ? "choose" : found.canEmail ? "email" : "document");
          }
        }
        if (firmParam) {
          const detail = slugParam ? await fetchFirm(slugParam).catch(() => null) : null;
          if (cancelled) return;
          const name = detail?.firm.name ?? "cette entreprise";
          setTarget({ registry: null, firmId: firmParam, name });
          setDeclared((d) => ({ ...d, name: d.name || name }));
          return setStep("document");
        }
        setStep("choose");
      } catch {
        if (!cancelled) {
          setError("Impossible de charger la page. Vérifie ta connexion et réessaie.");
          setStep("choose");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recherche dans l'annuaire Telemo pendant la saisie (nom, RCCM ou NIF).
  useEffect(() => {
    if (step !== "choose" || query.trim().length < 3) {
      setMatches([]);
      setSearched(false);
      return;
    }
    const id = ++seq.current;
    const timer = setTimeout(() => {
      lookupCompanies(query.trim())
        .then((found) => {
          if (id !== seq.current) return;
          setMatches(found);
          setSearched(true);
        })
        .catch(() => undefined);
    }, 450);
    return () => clearTimeout(timer);
  }, [query, step]);

  // Compte à rebours du code (10 minutes).
  useEffect(() => {
    if (step !== "code") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  function pick(m: CompanyMatch) {
    setError(null);
    setTarget({ registry: m, firmId: null, name: m.name });
    setDeclared((d) => ({ ...d, name: m.name, regNumber: m.regNumber, nif: d.nif || m.nif || "" }));
    setStep(m.claimed ? "choose" : m.canEmail ? "email" : "document");
    if (m.claimed) setError("Cette Page est déjà gérée. Si c'est une erreur, utilise « Signaler une erreur » sur sa fiche.");
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    if (!target?.registry) return;
    setError(null);
    setBusy(true);
    try {
      const res = await startEmailClaim(target.registry.id, email);
      setClaimId(res.claimId);
      setMaskedEmail(res.maskedEmail);
      setExpiresAt(Date.now() + res.expiresInSeconds * 1000);
      setNow(Date.now());
      setCode("");
      setStep("code");
    } catch (err) {
      if (err instanceof ClaimApiError) {
        if (err.code === "email_mismatch") {
          setError(err.locked ? err.message : `${err.message} Il te reste ${err.remaining} essai${(err.remaining ?? 0) > 1 ? "s" : ""}.`);
        } else if (err.code === "no_email") {
          setStep("document");
          setError(err.message);
        } else {
          setError(err.message);
        }
      } else {
        setError("Impossible d'envoyer le code. Réessaie dans un instant.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function checkCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await verifyEmailClaim(claimId, code.trim());
      setDoneSlug(res.page.slug);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de vérifier le code. Réessaie dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  async function sendDocument(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!declared.name.trim()) return setError("Indique le nom de l'entreprise.");
    if (declared.regNumber.trim().length < 6) return setError("Indique le numéro RCCM, tel qu'il figure sur le document.");
    if (!file) return setError("Choisis le document RCCM (PDF ou photo).");
    if (file.size > MAX_DOC_BYTES) return setError("Document trop lourd : 5 Mo maximum.");
    setBusy(true);
    try {
      await submitDocumentClaim(
        file,
        { name: declared.name.trim(), regNumber: declared.regNumber.trim(), nif: declared.nif?.trim() || null, orgType: declared.orgType || null, website: declared.website?.trim() || null, city: declared.city || null },
        target?.firmId
      );
      setStep("pending");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer le document. Réessaie dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  const secondsLeft = Math.max(0, Math.round((expiresAt - now) / 1000));
  const clock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;

  return (
    <Frame
      outerClass="min-h-screen bg-[#fafbf8]"
      header={
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
            <a href="/" className="inline-flex min-h-11 shrink-0 items-center">
              <img src="/brand/logo-sombre.png" alt="AOMakity" width={150} height={30} className="h-7 w-auto" />
            </a>
            <a href="/app/organisation" className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Retour
            </a>
          </div>
        </header>
      }
      mainClass="mx-auto max-w-2xl space-y-5 px-5 pb-24 pt-8 sm:pt-12"
    >
      <div className="space-y-5">
      <a href="/app/organisation" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Mon entreprise
      </a>
      <h1 className="font-head text-3xl font-bold text-ink">Faire vérifier ma Page</h1>
      <p className="text-ink-soft">
        Une Page vérifiée porte le badge vert : tout le monde voit que l'entreprise a prouvé son identité et qu'elle la gère elle-même.
      </p>
      <img src={verificationImage} alt="" loading="lazy" className="hidden h-44 w-full rounded-2xl object-cover object-[50%_30%] sm:block" />

      {step === "loading" && (
        <div className="flex justify-center py-16">
          <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )}

      {step === "has-page" && state?.page && (
        <Card>
          <p className="flex items-center gap-2 font-head text-xl font-bold text-ink">
            <FirmBadge firm={state.page} className="h-6 w-6" /> Tu gères déjà une Page
          </p>
          <p className="mt-2 text-sm text-ink-soft">
            <strong>{state.page.name}</strong> est vérifiée. Pour l'instant, une personne gère une seule Page.
          </p>
          <a href={`/entreprises/${state.page.slug}`} className={`${PRIMARY} mt-5`}>
            Voir ma Page
          </a>
        </Card>
      )}

      {step === "pending" && (
        <Card>
          <p className="flex items-center gap-2 font-head text-xl font-bold text-ink">
            <Clock className="h-5 w-5 text-lime-deep" aria-hidden="true" /> Document envoyé
          </p>
          <p className="mt-2 text-sm text-ink-soft">
            Ton document est en cours d'examen par l'équipe AOMakity. Il n'est visible que par elle et n'est jamais publié. Le résultat s'affiche sur la page « Mon entreprise ».
          </p>
          <a href="/app/organisation" className={`${PRIMARY} mt-5`}>
            Retour à Mon entreprise
          </a>
        </Card>
      )}

      {step === "choose" && (
        <Card>
          <h2 className="font-head text-xl font-bold text-ink">Quelle entreprise ?</h2>
          <p className="mt-1 text-sm text-ink-soft">Tape son nom, son numéro RCCM ou son NIF : on la cherche dans l'annuaire des fournisseurs de Telemo.</p>
          <input
            aria-label="Nom, RCCM ou NIF de l'entreprise"
            value={query}
            onChange={(e) => {
              setError(null);
              setQuery(e.target.value);
            }}
            className={`${INPUT_CLASS} mt-4`}
          />
          {error && <div className="mt-3"><Alert>{error}</Alert></div>}
          {matches.length > 0 && (
            <ul className="mt-3 space-y-2">
              {matches.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => pick(m)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-line bg-white px-3 py-2.5 text-left hover:border-lime"
                  >
                    <Building2 className="h-5 w-5 shrink-0 text-lime-deep" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">{m.name}</span>
                      <span className="block truncate text-xs text-ink-soft">
                        RCCM {m.regNumber}
                        {m.city ? ` · ${m.city}` : ""}
                        {m.claimed ? " · Page déjà gérée" : ""}
                      </span>
                    </span>
                    {!m.claimed && <span className="shrink-0 text-xs font-semibold text-lime-deep">La mienne</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {searched && matches.length === 0 && <p className="mt-3 text-sm text-ink-soft">Aucune entreprise trouvée dans l'annuaire.</p>}
          <button
            type="button"
            onClick={() => {
              setError(null);
              setTarget({ registry: null, firmId: null, name: declared.name });
              setStep("document");
            }}
            className="mt-4 cursor-pointer text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime"
          >
            Mon entreprise n'est pas dans la liste : envoyer mon document RCCM
          </button>
        </Card>
      )}

      {step === "email" && target?.registry && (
        <form onSubmit={sendCode} noValidate>
          <Card>
            <h2 className="font-head text-xl font-bold text-ink">{target.name}</h2>
            <p className="text-xs text-ink-soft">RCCM {target.registry.regNumber}</p>
            <div className="mt-4 flex items-start gap-3 rounded-xl bg-surface p-3">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-lime-deep" aria-hidden="true" />
              <p className="text-sm text-ink">
                Cette entreprise est inscrite sur Telemo avec une adresse email. Pour prouver que c'est bien la tienne, <strong>tape cette adresse</strong> : on t'enverra un code à 6 chiffres.
              </p>
            </div>
            <label htmlFor="telemo-email" className="mt-4 block text-sm font-semibold text-ink">
              Email enregistré chez Telemo
            </label>
            <input
              id="telemo-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              value={email}
              onChange={(e) => {
                setError(null);
                setEmail(e.target.value);
              }}
              className={`${INPUT_CLASS} mt-1.5`}
            />
            <p className="mt-1 text-xs text-ink-soft">3 essais maximum. Si tu ne connais pas cette adresse, envoie ton document RCCM à la place.</p>
            {error && <div className="mt-3"><Alert>{error}</Alert></div>}
            <button type="submit" disabled={busy || !email.trim()} className={`${PRIMARY} mt-4`}>
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Mail className="h-4 w-4" aria-hidden="true" />}
              Envoyer le code
            </button>
            <button type="button" onClick={() => { setError(null); setStep("document"); }} className="mt-3 w-full cursor-pointer text-center text-sm font-semibold text-ink-soft underline underline-offset-4 hover:text-ink">
              Envoyer mon document RCCM à la place
            </button>
          </Card>
        </form>
      )}

      {step === "code" && (
        <form onSubmit={checkCode} noValidate>
          <Card>
            <h2 className="font-head text-xl font-bold text-ink">Saisis le code reçu</h2>
            <p className="mt-2 text-sm text-ink-soft">
              Un code à 6 chiffres vient d'être envoyé à <strong className="inline-block whitespace-nowrap font-mono text-ink">{maskedEmail}</strong>. Ouvre cette boîte mail pour le lire.
            </p>
            <label htmlFor="claim-code" className="mt-4 block text-sm font-semibold text-ink">
              Code à 6 chiffres
            </label>
            <input
              id="claim-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => {
                setError(null);
                setCode(e.target.value.replace(/\D/g, ""));
              }}
              className={`${INPUT_CLASS} mt-1.5 text-center font-mono text-2xl tracking-[0.5em]`}
            />
            <p className="mt-1 text-xs text-ink-soft">{secondsLeft > 0 ? `Le code expire dans ${clock}.` : "Le code a expiré : demande-en un nouveau."}</p>
            {error && <div className="mt-3"><Alert>{error}</Alert></div>}
            <button type="submit" disabled={busy || code.length !== 6 || secondsLeft === 0} className={`${PRIMARY} mt-4`}>
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
              Vérifier ma Page
            </button>
            <button type="button" onClick={() => { setError(null); setStep("email"); }} className="mt-3 w-full cursor-pointer text-center text-sm font-semibold text-ink-soft underline underline-offset-4 hover:text-ink">
              Recevoir un nouveau code
            </button>
          </Card>
        </form>
      )}

      {step === "document" && (
        <form onSubmit={sendDocument} noValidate>
          <Card>
            <h2 className="font-head text-xl font-bold text-ink">Envoyer mon document RCCM</h2>
            <p className="mt-1 text-sm text-ink-soft">
              {target?.registry
                ? "Aucun email n'est utilisable pour cette entreprise sur Telemo : l'équipe AOMakity vérifie ton document à la main."
                : "Ton entreprise n'est pas dans l'annuaire Telemo : l'équipe AOMakity vérifie ton document à la main."}
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="d-name" className="text-sm font-semibold text-ink">Nom de l'entreprise</label>
                <input id="d-name" maxLength={120} value={declared.name} onChange={(e) => setDeclared({ ...declared, name: e.target.value })} className={`${INPUT_CLASS} mt-1.5`} />
              </div>
              <div>
                <label htmlFor="d-rccm" className="text-sm font-semibold text-ink">Numéro RCCM</label>
                <input id="d-rccm" maxLength={40} value={declared.regNumber} placeholder="GN.TCC.2024.B.01234" onChange={(e) => setDeclared({ ...declared, regNumber: e.target.value })} className={`${INPUT_CLASS} mt-1.5`} />
              </div>
              <div>
                <label htmlFor="d-nif" className="text-sm font-semibold text-ink">NIF <span className="font-normal text-ink-soft">(facultatif)</span></label>
                <input id="d-nif" maxLength={24} value={declared.nif ?? ""} onChange={(e) => setDeclared({ ...declared, nif: e.target.value })} className={`${INPUT_CLASS} mt-1.5`} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="d-type" className="text-sm font-semibold text-ink">Statut <span className="font-normal text-ink-soft">(facultatif)</span></label>
                <select id="d-type" value={declared.orgType ?? ""} onChange={(e) => setDeclared({ ...declared, orgType: e.target.value })} className={`${INPUT_CLASS} mt-1.5`}>
                  <option value="">Choisir</option>
                  {ORG_TYPES.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="d-file" className="text-sm font-semibold text-ink">Document RCCM</label>
                <label
                  htmlFor="d-file"
                  className="mt-1.5 flex min-h-20 cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-line bg-surface px-4 py-3 hover:border-lime"
                >
                  {file ? <Check className="h-6 w-6 shrink-0 text-lime-deep" aria-hidden="true" /> : <FileUp className="h-6 w-6 shrink-0 text-ink-soft" aria-hidden="true" />}
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-semibold text-ink">{file ? file.name : "Choisir un fichier"}</span>
                    <span className="block text-xs text-ink-soft">{file ? `${(file.size / 1024 / 1024).toFixed(1)} Mo` : "PDF, JPEG, PNG ou WebP · 5 Mo maximum"}</span>
                  </span>
                </label>
                <input
                  id="d-file"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    setError(null);
                    setFile(e.target.files?.[0] ?? null);
                  }}
                />
                <p className="mt-1.5 flex items-start gap-1.5 text-xs text-ink-soft">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime-deep" aria-hidden="true" />
                  Ton document n'est vu que par l'équipe AOMakity : il n'est jamais affiché publiquement.
                </p>
              </div>
            </div>
            {error && <div className="mt-3"><Alert>{error}</Alert></div>}
            <button type="submit" disabled={busy} className={`${PRIMARY} mt-4`}>
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileUp className="h-4 w-4" aria-hidden="true" />}
              Envoyer pour vérification
            </button>
          </Card>
        </form>
      )}

      {step === "done" && (
        <Card>
          <div className="flex items-center gap-3">
            <FirmBadge firm={{ verified: 1, managed_by: "owner" }} className="h-10 w-10" />
            <div>
              <p className="font-head text-2xl font-bold text-ink">Page vérifiée</p>
              <p className="text-sm text-ink-soft">{target?.name} porte maintenant le badge vert.</p>
            </div>
          </div>
          <a href={doneSlug ? `/entreprises/${doneSlug}` : "/app/organisation"} className={`${PRIMARY} mt-5`}>
            Voir ma Page
          </a>
        </Card>
      )}
      </div>
    </Frame>
  );
}