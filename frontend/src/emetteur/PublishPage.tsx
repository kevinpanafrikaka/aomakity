import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { ArrowLeft, CalendarDays, Check, CircleAlert, FileText, LoaderCircle, MapPin, Plus, Tag, Trash2, Upload } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { Amount } from "../components/aom/Aom";
import Dropdown from "../components/app/Dropdown";
import { rememberAfterTopup } from "../lib/api";
import { PUBLISH_COST } from "../lib/aom";
import {
  deleteIssuerDraft,
  deleteTenderDocument,
  fetchIssuerTender,
  publishIssuerTender,
  saveIssuerTender,
  tenderDocumentUrl,
  tenderImageUrl,
  uploadTenderDocument,
  uploadTenderImage,
  type Criterion,
  type IssuerTender,
  type RequiredDoc,
} from "../lib/issuer";
import ImageField from "./ImageField";
import RegisterForm from "./RegisterForm";
import { useIssuerSpace } from "./context";
import { BTN, BTN_LIGHT, CARD, Empty, ErrorNote, FIELD, Picture, formatDeadline } from "./ui";

// « Publier un AO » (28/12/2026) : trois étapes, enregistrées en brouillon à chaque passage. La publication elle-même
// reste fermée tant que le dépôt des candidatures en ligne n'existe pas (lists.publishOpen, réglé côté serveur).

type Step = 1 | 2 | 3;
const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: "L'avis" },
  { n: 2, label: "Le dossier" },
  { n: 3, label: "Publication" },
];

const DAY_MS = 86_400_000;
const SLICE_DAYS = 15;
const DURATIONS = [15, 30, 45, 60];
const MAX_DAYS = 60;
const MAX_DOC_BYTES = 10 * 1024 * 1024;

// Listes proposées selon le type de marché : un point de départ que l'émetteur ajuste.
const BASE_DOCS: RequiredDoc[] = [
  { label: "Offre technique", required: true },
  { label: "Offre financière", required: true },
  { label: "RCCM et NIF", required: true },
];
const PROPOSALS: Record<string, { docs: RequiredDoc[]; criteria: Criterion[] }> = {
  Travaux: {
    docs: [...BASE_DOCS, { label: "Planning d'exécution", required: true }, { label: "Références de travaux similaires", required: false }],
    criteria: [{ label: "Prix", points: 40 }, { label: "Expérience de travaux similaires", points: 35 }, { label: "Délai d'exécution", points: 25 }],
  },
  Fournitures: {
    docs: [...BASE_DOCS, { label: "Fiches techniques des produits", required: true }],
    criteria: [{ label: "Prix", points: 50 }, { label: "Conformité technique", points: 30 }, { label: "Délai de livraison", points: 20 }],
  },
  Services: {
    docs: [...BASE_DOCS, { label: "Références de prestations similaires", required: false }],
    criteria: [{ label: "Prix", points: 40 }, { label: "Qualité de l'offre technique", points: 35 }, { label: "Expérience", points: 25 }],
  },
  Consultance: {
    docs: [...BASE_DOCS, { label: "CV des experts", required: true }, { label: "Références de missions similaires", required: false }],
    criteria: [{ label: "Méthodologie", points: 40 }, { label: "Qualification des experts", points: 35 }, { label: "Prix", points: 25 }],
  },
};

const MISSING: Record<string, { label: string; step: Step }> = {
  title: { label: "Le titre", step: 1 },
  procurementType: { label: "Le type de marché", step: 1 },
  sector: { label: "Le secteur", step: 1 },
  region: { label: "La région", step: 1 },
  image: { label: "L'image", step: 1 },
  descriptionOrDocument: { label: "Une description de 80 caractères ou le dossier PDF", step: 1 },
  requiredDocs: { label: "Les pièces à fournir", step: 2 },
  criteria: { label: "Des critères qui totalisent 100 points", step: 2 },
};

const today = () => Math.floor(Date.now() / DAY_MS);
const dayString = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const daysUntil = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS) - today();
const fileSize = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`);

function Labeled({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="mb-1.5 block text-[15px] font-bold text-ink">
          {label}
        </label>
      ) : (
        <span className="mb-1.5 block text-[15px] font-bold text-ink">{label}</span>
      )}
      {children}
    </div>
  );
}

export default function PublishPage() {
  const { id } = useParams();
  const { org, setOrg, tenders } = useIssuerSpace();
  const [created, setCreated] = useState<string | null>(null);
  const existing = id ? tenders.find((tender) => tender.id === id) : undefined;

  if (!org) return <RegisterForm onCreated={setOrg} />;
  // `created` : le brouillon vient d'être enregistré par cet éditeur, qui garde sa saisie.
  if (id && id !== created && (!existing || existing.status !== "draft")) return <Empty title="Brouillon introuvable" />;
  return <Editor key={id && id !== created ? id : "nouveau"} initial={id === created ? undefined : existing} onCreated={setCreated} />;
}

function Editor({ initial, onCreated }: { initial?: IssuerTender; onCreated: (id: string) => void }) {
  const navigate = useNavigate();
  const { me, org, lists, balance, reloadBalance, reloadTenders, verified } = useIssuerSpace();
  const [step, setStep] = useState<Step>(1);
  const [saved, setSaved] = useState<IssuerTender | null>(initial ?? null);
  const [form, setForm] = useState({
    title: initial?.title ?? "",
    reference: initial?.reference ?? "",
    description: initial?.description ?? "",
    procurementType: initial?.procurementType ?? "",
    sector: initial?.sector ?? "",
    region: initial?.region ?? "",
    date: initial?.deadlineAt?.slice(0, 10) ?? "",
    time: initial?.deadlineAt?.slice(11, 16) ?? "17:00",
  });
  const [docs, setDocs] = useState<RequiredDoc[]>(initial?.requiredDocs ?? []);
  const [criteria, setCriteria] = useState<Criterion[]>(initial?.criteria ?? []);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null); // choisie, pas encore envoyée
  const [pdf, setPdf] = useState<File | null>(null);
  const [busy, setBusy] = useState<"save" | "next" | "publish" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pdfInput = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLOListElement>(null);

  useEffect(() => () => void (image && URL.revokeObjectURL(image.url)), [image]);

  const set = (values: Partial<typeof form>) => {
    setNotice(false);
    setForm((current) => ({ ...current, ...values }));
  };
  const imageSrc = image?.url ?? (saved ? tenderImageUrl(saved) : null);
  const documentName = pdf?.name ?? saved?.document?.name ?? null;
  const documentSize = pdf?.size ?? saved?.document?.size ?? 0;
  const total = criteria.reduce((sum, c) => sum + c.points, 0);

  async function save(date = form.date): Promise<IssuerTender> {
    if (form.title.trim().length < 10) {
      setStep(1);
      throw new Error("Écris un titre d'au moins 10 caractères.");
    }
    const filledCriteria = criteria.filter((c) => c.label.trim());
    if (filledCriteria.some((c) => c.points < 1)) throw new Error("Donne au moins 1 point à chaque critère.");
    let tender = await saveIssuerTender(saved?.id ?? null, {
      title: form.title.trim(),
      reference: form.reference.trim() || null,
      description: form.description.trim(),
      procurementType: form.procurementType || null,
      sector: form.sector || null,
      region: form.region || null,
      deadlineAt: date ? `${date}T${form.time || "17:00"}` : null,
      requiredDocs: docs.filter((d) => d.label.trim()),
      criteria: filledCriteria,
    });
    // Retenu tout de suite : si l'envoi d'un fichier échoue, le prochain essai modifie ce brouillon au lieu d'en créer un autre.
    setSaved(tender);
    if (!saved) {
      onCreated(tender.id);
      navigate(`/app/emetteur/publier/${tender.id}`, { replace: true });
    }
    if (image) {
      await uploadTenderImage(tender.id, image.blob);
      setImage(null);
    }
    if (pdf) {
      await uploadTenderDocument(tender.id, pdf);
      setPdf(null);
    }
    if (image || pdf) {
      tender = await fetchIssuerTender(tender.id);
      setSaved(tender);
    }
    await reloadTenders().catch(() => undefined);
    return tender;
  }

  async function run(kind: NonNullable<typeof busy>, action: () => Promise<void>) {
    setError(null);
    setNotice(false);
    setBusy(kind);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue. Réessaie.");
    } finally {
      setBusy(null);
    }
  }

  function go(next: Step) {
    void run("next", async () => {
      if (next === 2 && docs.length === 0 && criteria.length === 0) {
        const proposal = PROPOSALS[form.procurementType];
        if (proposal) {
          setDocs(proposal.docs);
          setCriteria(proposal.criteria);
        }
      }
      // Première visite de l'étape 3 : 30 jours proposés, enregistrés tout de suite avec le brouillon.
      const date = next === 3 && !form.date ? dayString(today() + 30) : form.date;
      if (date !== form.date) set({ date });
      await save(date);
      setStep(next);
      top.current?.scrollIntoView({ block: "center" });
    });
  }

  function pickPdf(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setNotice(false);
    if (file.type !== "application/pdf") return setError("Le dossier doit être un fichier PDF.");
    if (file.size > MAX_DOC_BYTES) return setError("Le dossier dépasse 10 Mo.");
    setError(null);
    setPdf(file);
  }

  function removePdf() {
    if (pdf) return setPdf(null);
    void run("save", async () => {
      if (!saved) return;
      await deleteTenderDocument(saved.id);
      setSaved(await fetchIssuerTender(saved.id));
    });
  }

  const preview = (
    <Preview
      org={org?.name ?? me.companyName ?? ""}
      logo={me.companyLogoUrl}
      image={imageSrc}
      title={form.title}
      description={form.description}
      tags={[
        [MapPin, form.region],
        [Tag, form.sector],
        [FileText, form.procurementType],
      ]}
      deadline={form.date ? formatDeadline(`${form.date} ${form.time || "17:00"}`) : null}
    />
  );

  return (
    <>
      <ol ref={top} className="grid grid-cols-3 gap-2 sm:gap-4">
        {STEPS.map(({ n, label }) => (
          <li key={n}>
            <button
              type="button"
              disabled={busy !== null || n === step}
              aria-current={n === step ? "step" : undefined}
              onClick={() => go(n)}
              className={`min-h-11 w-full border-t-4 pt-2.5 text-left text-sm font-bold sm:text-[15px] ${n === step ? "" : "cursor-pointer"} ${n <= step ? "border-lime text-ink" : "border-line text-ink-soft"}`}
            >
              {n < step ? <Check className="mr-1 inline h-4 w-4 text-lime-deep" aria-hidden="true" /> : `${n}. `}
              {label}
            </button>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_330px]">
        <div className={`${CARD} min-w-0 p-5 sm:p-7`}>
          {step === 1 && (
            <div className="space-y-6">
              <Labeled label="Titre" htmlFor="ao-title">
                <input id="ao-title" className={FIELD} maxLength={300} value={form.title} onChange={(e) => set({ title: e.target.value })} />
              </Labeled>
              <Labeled label="Description" htmlFor="ao-description">
                <textarea id="ao-description" rows={5} className={`${FIELD} leading-relaxed`} maxLength={20000} value={form.description} onChange={(e) => set({ description: e.target.value })} />
              </Labeled>
              <div className="grid gap-5 sm:grid-cols-2">
                <Labeled label="Type">
                  <Dropdown variant="form" label="Type" placeholder="Choisir" value={form.procurementType} options={lists.procurementTypes.map((v) => ({ value: v, label: v }))} onChange={(procurementType) => set({ procurementType })} />
                </Labeled>
                <Labeled label="Secteur">
                  <Dropdown variant="form" label="Secteur" placeholder="Choisir" value={form.sector} options={lists.sectors.map((v) => ({ value: v, label: v }))} onChange={(sector) => set({ sector })} />
                </Labeled>
                <Labeled label="Région">
                  <Dropdown variant="form" label="Région" placeholder="Choisir" value={form.region} options={lists.regions.map((v) => ({ value: v, label: v === "National" ? "Toute la Guinée" : v }))} onChange={(region) => set({ region })} />
                </Labeled>
                <Labeled label="Référence (facultatif)" htmlFor="ao-reference">
                  <input id="ao-reference" className={FIELD} maxLength={80} value={form.reference} onChange={(e) => set({ reference: e.target.value })} />
                </Labeled>
              </div>
              <Labeled label="Image">
                <ImageField
                  src={imageSrc}
                  logoUrl={me.companyLogoUrl}
                  onImage={(blob) => {
                    setNotice(false);
                    setImage({ blob, url: URL.createObjectURL(blob) });
                  }}
                />
              </Labeled>
              <Labeled label="Dossier d'appel d'offres (PDF, 10 Mo max)">
                {documentName ? (
                  <div className="flex items-center gap-3 rounded-lg border border-line px-4 py-3">
                    <FileText className="h-6 w-6 shrink-0 text-lime-deep" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      {pdf || !saved ? (
                        <span className="block truncate text-[15px] font-bold text-ink">{documentName}</span>
                      ) : (
                        <a href={tenderDocumentUrl(saved.id)} target="_blank" rel="noreferrer" className="block truncate text-[15px] font-bold text-ink underline">
                          {documentName}
                        </a>
                      )}
                      <span className="text-sm text-ink-soft">{fileSize(documentSize)}</span>
                    </span>
                    <button type="button" aria-label="Retirer le dossier" disabled={busy !== null} onClick={removePdf} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-surface">
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => pdfInput.current?.click()} className="flex min-h-16 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#a9b8a0] bg-surface px-4 text-[15px] font-bold text-lime-deep">
                    <Upload className="h-4 w-4" aria-hidden="true" /> Ajouter le PDF
                  </button>
                )}
                <input ref={pdfInput} type="file" accept="application/pdf" onChange={pickPdf} className="hidden" aria-label="Dossier d'appel d'offres" />
              </Labeled>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8">
              <section>
                <h2 className="font-sans! text-lg font-bold text-ink">Pièces à fournir</h2>
                <ul className="mt-3 divide-y divide-line rounded-lg border border-line empty:hidden">
                  {docs.map((doc, index) => (
                    <li key={index} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 sm:flex-nowrap">
                      <input
                        aria-label={`Pièce ${index + 1}`}
                        value={doc.label}
                        maxLength={160}
                        placeholder="Nom de la pièce"
                        onChange={(e) => setDocs(docs.map((d, i) => (i === index ? { ...d, label: e.target.value } : d)))}
                        className="min-h-11 w-full min-w-0 rounded-md bg-transparent px-1.5 text-[15px] font-semibold text-ink sm:flex-1"
                      />
                      <button
                        type="button"
                        aria-pressed={doc.required}
                        aria-label={`${doc.label || "Pièce"} : obligatoire`}
                        onClick={() => setDocs(docs.map((d, i) => (i === index ? { ...d, required: !d.required } : d)))}
                        className={`min-h-9 shrink-0 cursor-pointer rounded-full px-3 text-xs font-bold ${doc.required ? "bg-[#e6f2d8] text-[#3f6419]" : "bg-surface text-ink-soft"}`}
                      >
                        {doc.required ? "Obligatoire" : "Facultative"}
                      </button>
                      <RemoveButton label={`Retirer ${doc.label || "la pièce"}`} onClick={() => setDocs(docs.filter((_, i) => i !== index))} />
                    </li>
                  ))}
                </ul>
                {docs.length < 20 && <AddButton onClick={() => setDocs([...docs, { label: "", required: true }])}>Ajouter une pièce</AddButton>}
              </section>
              <section>
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-sans! text-lg font-bold text-ink">Critères de notation</h2>
                  <span className={`shrink-0 text-[15px] font-bold ${total === 100 ? "text-lime-deep" : "text-[#b3401f] dark:text-[#ff9d7d]"}`}>{total} / 100 points</span>
                </div>
                <ul className="mt-3 divide-y divide-line rounded-lg border border-line empty:hidden">
                  {criteria.map((criterion, index) => (
                    <li key={index} className="flex flex-wrap items-center gap-2 px-3 py-2 sm:flex-nowrap">
                      <input
                        aria-label={`Critère ${index + 1}`}
                        value={criterion.label}
                        maxLength={160}
                        placeholder="Nom du critère"
                        onChange={(e) => setCriteria(criteria.map((c, i) => (i === index ? { ...c, label: e.target.value } : c)))}
                        className="min-h-11 w-full min-w-0 rounded-md bg-transparent sm:flex-1 px-1.5 text-[15px] font-semibold text-ink"
                      />
                      <input
                        aria-label={`Points : ${criterion.label || `critère ${index + 1}`}`}
                        inputMode="numeric"
                        value={criterion.points || ""}
                        onChange={(e) => {
                          const points = Math.min(100, Number(e.target.value.replace(/\D/g, "")));
                          setCriteria(criteria.map((c, i) => (i === index ? { ...c, points } : c)));
                        }}
                        className="h-11 w-16 shrink-0 rounded-md border border-[#cfd8c8] bg-white text-center text-[15px] font-bold text-ink dark:border-line"
                      />
                      <RemoveButton label={`Retirer ${criterion.label || "le critère"}`} onClick={() => setCriteria(criteria.filter((_, i) => i !== index))} />
                    </li>
                  ))}
                </ul>
                {criteria.length < 10 && <AddButton onClick={() => setCriteria([...criteria, { label: "", points: Math.max(0, 100 - total) }])}>Ajouter un critère</AddButton>}
              </section>
            </div>
          )}

          {step === 3 && (
            <PublicationStep
              date={form.date}
              time={form.time}
              onChange={set}
              balance={balance}
              missing={(saved?.missing ?? []).filter((key) => MISSING[key])}
              onFix={go}
              verified={verified}
            />
          )}

          {step === 3 && <div className="mt-8 lg:hidden">{preview}</div>}

          {error && (
            <div className="mt-6">
              <ErrorNote>{error}</ErrorNote>
            </div>
          )}
          {notice && (
            <p role="status" className="mt-6 flex items-center gap-2 text-[15px] font-bold text-lime-deep">
              <Check className="h-4 w-4" aria-hidden="true" /> Brouillon enregistré
            </p>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-5">
            {step > 1 && (
              <button type="button" disabled={busy !== null} className={BTN_LIGHT} onClick={() => go((step - 1) as Step)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Retour
              </button>
            )}
            <button
              type="button"
              disabled={busy !== null}
              className={`${BTN_LIGHT} ${step === 1 ? "" : "order-last w-full sm:order-none sm:w-auto"}`}
              onClick={() =>
                run("save", async () => {
                  await save();
                  setNotice(true);
                })
              }
            >
              {busy === "save" && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Enregistrer
            </button>
            <span className={step === 3 ? "hidden flex-1 sm:block" : "flex-1"} />
            {step < 3 ? (
              <button type="button" disabled={busy !== null} className={BTN} onClick={() => go((step + 1) as Step)}>
                {busy === "next" && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Continuer
              </button>
            ) : (
              <PublishButton
                open={lists.publishOpen}
                date={form.date}
                balance={balance}
                verified={verified}
                busy={busy === "publish"}
                disabled={busy !== null}
                onTopup={(need) =>
                  run("publish", async () => {
                    const tender = await save();
                    rememberAfterTopup(`/app/emetteur/publier/${tender.id}`);
                    navigate(`/app/emetteur/solde?besoin=${need}`);
                  })
                }
                onPublish={() =>
                  run("publish", async () => {
                    const tender = await save();
                    if (tender.missing.length) throw new Error("Complète l'avis avant de publier.");
                    await publishIssuerTender(tender.id);
                    reloadBalance();
                    await reloadTenders().catch(() => undefined);
                    navigate(`/app/emetteur/publications/${tender.id}`, { replace: true });
                  })
                }
              />
            )}
          </div>

          {saved && (
            <button
              type="button"
              disabled={busy !== null}
              onBlur={() => setConfirmDelete(false)}
              onClick={() => {
                if (!confirmDelete) return setConfirmDelete(true);
                void run("delete", async () => {
                  await deleteIssuerDraft(saved.id);
                  await reloadTenders().catch(() => undefined);
                  navigate("/app/emetteur/publications", { replace: true });
                });
              }}
              className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold text-[#b3401f] dark:text-[#ff9d7d]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" /> {confirmDelete ? "Confirmer la suppression" : "Supprimer le brouillon"}
            </button>
          )}
        </div>
        <div className="hidden lg:block">{preview}</div>
      </div>
    </>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="ml-auto flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-surface hover:text-ink">
      <Trash2 className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-[15px] font-bold text-lime-deep">
      <Plus className="h-4 w-4" aria-hidden="true" /> {children}
    </button>
  );
}

const costFor = (date: string) => Math.max(1, Math.ceil(Math.max(1, daysUntil(date)) / SLICE_DAYS)) * PUBLISH_COST;
const validDate = (date: string) => !!date && daysUntil(date) >= 2 && daysUntil(date) <= MAX_DAYS;

function PublicationStep({
  date,
  time,
  onChange,
  balance,
  missing,
  onFix,
  verified,
}: {
  date: string;
  time: string;
  onChange: (values: { date?: string; time?: string }) => void;
  balance: number | null;
  missing: string[];
  onFix: (step: Step) => void;
  verified: boolean;
}) {
  const ok = validDate(date);
  const cost = ok ? costFor(date) : 0;
  const days = date ? daysUntil(date) : 0;
  const after = balance === null ? null : balance - cost;
  return (
    <div className="space-y-7">
      {(missing.length > 0 || !verified) && (
        <section className="rounded-xl border border-[#f0d48a] bg-[#fff8e6] p-4 text-[#5f4100]">
          <h2 className="font-sans! flex items-center gap-2 text-[15px] font-bold">
            <CircleAlert className="h-5 w-5 shrink-0" aria-hidden="true" /> À compléter avant de publier
          </h2>
          <ul className="mt-1.5">
            {missing.map((key) => (
              <li key={key}>
                <button type="button" onClick={() => onFix(MISSING[key]!.step)} className="min-h-10 cursor-pointer text-left text-[15px] font-semibold underline">
                  {MISSING[key]!.label}
                </button>
              </li>
            ))}
            {!verified && (
              <li>
                <a href="/app/emetteur/organisation#verification" className="inline-flex min-h-10 items-center text-[15px] font-semibold underline">
                  Vérifier ton entreprise
                </a>
              </li>
            )}
          </ul>
        </section>
      )}

      <section>
        <h2 className="font-sans! text-lg font-bold text-ink">Durée de publication</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {DURATIONS.map((duration, index) => {
            const on = days === duration;
            return (
              <button
                key={duration}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ date: dayString(today() + duration) })}
                className={`relative flex cursor-pointer flex-col items-center rounded-xl border-2 px-3 py-4 ${on ? "border-lime bg-lime/10" : "border-line bg-white hover:border-lime"}`}
              >
                {on && (
                  <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-lime text-[#16211a]">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
                <span className="text-[17px] font-bold text-ink">{duration} jours</span>
                <Amount value={PUBLISH_COST * (index + 1)} coin={22} className="mt-2 text-lg font-bold text-ink" />
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-3">
        <Labeled label="Date limite de dépôt" htmlFor="ao-date">
          <input id="ao-date" type="date" className={`${FIELD} dark:[color-scheme:dark]`} min={dayString(today() + 2)} max={dayString(today() + MAX_DAYS)} value={date} onChange={(e) => onChange({ date: e.target.value })} />
        </Labeled>
        <Labeled label="Heure" htmlFor="ao-time">
          <input id="ao-time" type="time" className={`${FIELD} dark:[color-scheme:dark]`} value={time} onChange={(e) => onChange({ time: e.target.value })} />
        </Labeled>
      </div>
      {!ok && <ErrorNote>Choisis une date entre 2 et {MAX_DAYS} jours après aujourd'hui.</ErrorNote>}

      {ok && balance !== null && after !== null && (
        <dl className="space-y-3 rounded-xl bg-surface p-5 text-[15px] text-ink">
          <div className="flex items-center justify-between gap-3">
            <dt>Solde actuel</dt>
            <dd>
              <Amount value={balance} coin={20} className="font-bold" />
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt>
              Publication, {days} jours
            </dt>
            <dd>
              <Amount value={cost} sign="− " coin={20} className="font-bold" />
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-[#d5ddcf] pt-3 font-bold dark:border-line">
            <dt>{after >= 0 ? "Solde après publication" : "Il te manque"}</dt>
            <dd>
              <Amount value={Math.abs(after)} coin={20} />
            </dd>
          </div>
        </dl>
      )}
    </div>
  );
}

function PublishButton({
  open,
  date,
  balance,
  verified,
  busy,
  disabled,
  onTopup,
  onPublish,
}: {
  open: boolean;
  date: string;
  balance: number | null;
  verified: boolean;
  busy: boolean;
  disabled: boolean;
  onTopup: (need: number) => void;
  onPublish: () => void;
}) {
  if (!open) {
    return (
      <button type="button" disabled className={`${BTN} w-full sm:w-auto`}>
        Publier · ouvre bientôt
      </button>
    );
  }
  const short = validDate(date) && balance !== null ? costFor(date) - balance : 0;
  return (
    <button type="button" disabled={disabled || !verified || !validDate(date)} className={`${BTN} w-full sm:w-auto`} onClick={() => (short > 0 ? onTopup(short) : onPublish())}>
      {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} {short > 0 ? "Recharger mon solde" : "Publier"}
    </button>
  );
}

function Preview({
  org,
  logo,
  image,
  title,
  description,
  tags,
  deadline,
}: {
  org: string;
  logo: string | null;
  image: string | null;
  title: string;
  description: string;
  tags: [typeof MapPin, string][];
  deadline: string | null;
}) {
  const shown = useMemo(() => tags.filter(([, value]) => value), [tags]);
  return (
    <aside aria-label="Aperçu pour les soumissionnaires">
      <h2 className="font-sans! text-[15px] font-bold text-ink-soft">Aperçu pour les soumissionnaires</h2>
      <div className={`${CARD} mt-3 overflow-hidden`}>
        <Picture src={image} />
        <div className="p-5">
          <div className="flex items-center gap-3">
            {logo ? (
              <img src={logo} alt="" className="h-10 w-10 shrink-0 rounded-full border border-line bg-[#ffffff] object-cover" />
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#16211a] text-sm font-bold text-[#ffffff]">{org.charAt(0).toUpperCase()}</span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold text-ink">{org}</span>
              <span className="text-xs text-ink-soft">Publié sur AOMakity</span>
            </span>
          </div>
          <p className={`mt-4 break-words text-lg font-bold leading-snug ${title ? "text-ink" : "text-ink-soft"}`}>{title || "Titre de l'appel d'offres"}</p>
          {description && <p className="mt-2 line-clamp-4 break-words text-sm leading-relaxed text-ink-soft">{description}</p>}
          {shown.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-ink-soft">
              {shown.map(([Icon, value]) => (
                <span key={value} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1">
                  <Icon className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
                  {value}
                </span>
              ))}
            </div>
          )}
          {deadline && (
            <p className="mt-4 flex items-center gap-2 text-sm font-bold text-ink">
              <CalendarDays className="h-4 w-4 text-lime-deep" aria-hidden="true" />
              {deadline}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
