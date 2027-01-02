import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, CircleCheck, FileText, LoaderCircle, Lock, Upload } from "lucide-react";
import { PieceIcon } from "../components/icons/MenuImages";
import { BTN, BTN_LIGHT, CARD, formatDeadline } from "../emetteur/ui";
import { IssuerApiError } from "../lib/issuer";
import {
  fetchMyApplication,
  formatSize,
  formatStamp,
  myPieceUrl,
  removePiece,
  submitApplication,
  uploadPiece,
  withdrawApplication,
  type MyApplicationState,
} from "../lib/candidature";

// Dépôt d'une candidature à un AO publié sur AOMakity (28/12/2026, décisions de Kevin) : /app/candidature/<id de l'AO>.
// Un emplacement par pièce demandée (PDF), dépôt impossible s'il manque une pièce obligatoire, accusé de réception
// horodaté, remplacement ou retrait jusqu'à la date limite. Toutes ces règles sont aussi contrôlées par le serveur :
// cette page ne fait que guider.

const REASONS = {
  demo: { text: "C'est une démonstration : ce marché n'est pas réel, tu n'as aucun dossier à déposer.", action: { to: "/app", label: "Voir les vrais appels d'offres" } },
  own: { text: "C'est un appel d'offres de ton organisation.", action: null },
  plan: { text: "Il faut un forfait en cours pour déposer un dossier.", action: { to: "/abonnement", label: "Choisir un forfait" } },
  company: { text: "Vérifie ton entreprise pour déposer un dossier.", action: { to: "/app/organisation", label: "Vérifier mon entreprise" } },
} as const;

export default function CandidaturePage() {
  const { id = "" } = useParams();
  const [state, setState] = useState<MyApplicationState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // « slot-2 », « submit », « withdraw »
  const inputs = useRef<Record<number, HTMLInputElement | null>>({});

  const load = useCallback(() => {
    fetchMyApplication(id)
      .then(setState)
      .catch((err) => setLoadError(err instanceof IssuerApiError && err.code === "not_found" ? "Appel d'offres introuvable." : "Impossible de charger le dossier. Vérifie ta connexion et réessaie."));
  }, [id]);
  useEffect(load, [load]);

  async function run(key: string, action: () => Promise<MyApplicationState>) {
    setBusy(key);
    setError(null);
    try {
      setState(await action());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue. Réessaie.");
      if (err instanceof IssuerApiError && err.code === "deadline_passed") load();
    } finally {
      setBusy(null);
    }
  }

  function onFile(index: number, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !state) return;
    // Contrôles du navigateur pour épargner un envoi inutile (le serveur refait les mêmes, et lit le contenu du fichier).
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setError("Seuls les fichiers PDF sont acceptés.");
    if (file.size > state.maxBytes) return setError(`La pièce dépasse ${formatSize(state.maxBytes)}.`);
    void run(`slot-${index}`, () => uploadPiece(id, index, file));
  }

  if (loadError) return <p className="mx-auto max-w-3xl rounded-xl border border-line bg-white p-6 text-ink-soft">{loadError}</p>;
  if (!state) {
    return (
      <div className="flex justify-center py-16">
        <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
      </div>
    );
  }

  const { tender, application, reasons } = state;
  const canWrite = reasons.length === 0 && tender.accepting;
  // Retirer reste possible sans forfait : il a pu expirer depuis le dépôt.
  const canRemove = tender.accepting && !reasons.includes("own");
  const submitted = application?.status === "submitted";
  const files = new Map((application?.files ?? []).map((f) => [f.index, f]));
  const missing = tender.requiredDocs.flatMap((d, i) => (d.required && !files.has(i) ? [i] : []));

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/app" className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-lime-deep">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Appels d'offres
      </Link>

      <section className={`${CARD} mt-2 p-5 sm:p-7`}>
        <p className="text-sm font-bold text-ink-soft">{tender.orgName}</p>
        <h1 className="mt-1 font-head text-[22px] font-bold leading-tight text-ink sm:text-[24px]">{tender.title}</h1>
        <p className="mt-3 flex items-center gap-1.5 text-[15px] text-ink">
          <CalendarDays className="h-4 w-4 shrink-0 text-lime" aria-hidden="true" />
          Date limite : <span className="font-bold">{formatDeadline(tender.deadlineAt)}</span>
        </p>
        <p className="mt-3 flex items-start gap-1.5 text-sm text-ink-soft">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          L'émetteur verra ton dossier et la fiche de ton entreprise, email compris, seulement après la date limite.
        </p>
      </section>

      {reasons.length > 0 && (
        <section className={`${CARD} mt-4 p-5`}>
          {reasons.map((reason) => {
            const r = REASONS[reason];
            return (
              <div key={reason} className="flex flex-wrap items-center justify-between gap-3 py-1">
                <p className="text-[15px] text-ink">{r.text}</p>
                {r.action && (
                  <Link to={r.action.to} className={BTN}>
                    {r.action.label}
                  </Link>
                )}
              </div>
            );
          })}
        </section>
      )}

      {submitted && application?.receiptNo && application.submittedAt && (
        <section role="status" className="mt-4 rounded-xl border border-lime/50 bg-lime/10 p-5">
          <p className="flex items-center gap-2 text-[17px] font-bold text-ink">
            <CircleCheck className="h-5 w-5 text-lime-deep" aria-hidden="true" /> Dossier déposé
          </p>
          <p className="mt-1 text-[15px] text-ink">
            Accusé de réception <span className="font-bold">{application.receiptNo}</span>, le {formatStamp(application.submittedAt)} (heure de Conakry).
          </p>
        </section>
      )}

      {!tender.accepting && (
        <p className="mt-4 rounded-xl border border-line bg-surface p-5 text-[15px] text-ink">
          {tender.status === "cancelled" ? "Cet appel d'offres est annulé." : "Le dépôt est fermé."}
        </p>
      )}

      <section className={`${CARD} mt-4`}>
        <h2 className="border-b border-line px-5 py-4 text-[17px] font-bold text-ink">Pièces demandées</h2>
        <ul className="divide-y divide-line">
          {tender.requiredDocs.map((doc, index) => {
            const file = files.get(index);
            const working = busy === `slot-${index}`;
            return (
              <li key={index} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                  <PieceIcon label={doc.label} className="h-9 w-9" />
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-ink">{doc.label}</p>
                    <p className="text-sm text-ink-soft">{doc.required ? "Obligatoire" : "Facultative"}</p>
                    {file && (
                      <a href={myPieceUrl(id, index)} target="_blank" rel="noreferrer" className="mt-2 inline-flex max-w-full items-center gap-1.5 text-sm font-bold text-lime-deep">
                        <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{file.name}</span>
                        <span className="shrink-0 font-normal text-ink-soft">· {formatSize(file.size)}</span>
                      </a>
                    )}
                  </div>
                  </div>
                  {(canWrite || canRemove) && (
                    <div className="flex shrink-0 gap-2">
                      {canWrite && <>
                      <input ref={(el) => { inputs.current[index] = el; }} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => onFile(index, e)} />
                      <button type="button" disabled={busy !== null} onClick={() => inputs.current[index]?.click()} className={file ? BTN_LIGHT : BTN}>
                        {working ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                        {file ? "Remplacer" : "Ajouter"}
                      </button>
                      </>}
                      {file && !(submitted && doc.required) && (
                        <button type="button" disabled={busy !== null} onClick={() => run(`slot-${index}`, () => removePiece(id, index))} className={BTN_LIGHT}>
                          Retirer
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {canRemove && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {canWrite && !submitted && (
            <button type="button" disabled={busy !== null || missing.length > 0} onClick={() => run("submit", () => submitApplication(id))} className={BTN}>
              {busy === "submit" && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Déposer mon dossier
            </button>
          )}
          {application && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                if (window.confirm(submitted ? "Retirer ton dossier ? Ses pièces seront supprimées." : "Supprimer les pièces envoyées ?")) void run("withdraw", () => withdrawApplication(id));
              }}
              className={BTN_LIGHT}
            >
              {submitted ? "Retirer mon dossier" : "Tout supprimer"}
            </button>
          )}
          {canWrite && !submitted && missing.length > 0 && <p className="text-sm text-ink-soft">Ajoute les pièces obligatoires pour déposer.</p>}
        </div>
      )}
    </div>
  );
}
