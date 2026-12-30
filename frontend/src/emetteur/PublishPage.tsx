import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, CircleAlert, FileText, LoaderCircle, Plus, Tag, Trash2, Upload } from "lucide-react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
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
  PRIORITY_LABELS,
  type Criteria,
  type Priority,
  type IssuerTender,
  type RequiredDoc,
} from "../lib/issuer";
import ImageField from "./ImageField";
import RegisterForm from "./RegisterForm";
import TenderPreview from "./TenderPreview";
import { useIssuerSpace } from "./context";
import { TYPE_ICONS } from "./typeIcons";
import { BTN, BTN_LIGHT, BTN_SMALL, CARD, Empty, ErrorNote, FIELD, TenderHeader, formatDeadline } from "./ui";

// « Publier un AO » (28/12/2026) : trois étapes, enregistrées en brouillon à chaque passage. La publication elle-même
// reste fermée tant que le dépôt des candidatures en ligne n'existe pas (lists.publishOpen, réglé côté serveur).

type Step = 1 | 2 | 3;
const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: "L'avis" },
  { n: 2, label: "Le dossier" },
  { n: 3, label: "La publication" },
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
const PROPOSALS: Record<string, { docs: RequiredDoc[]; examples: string[] }> = {
  Travaux: {
    docs: [...BASE_DOCS, { label: "Planning d'exécution", required: true }, { label: "Références de travaux similaires", required: false }],
    examples: ["Avoir réalisé au moins 2 chantiers similaires", "Terminer les travaux en 6 mois au plus", "Garantir les travaux pendant 1 an"],
  },
  Fournitures: {
    docs: [...BASE_DOCS, { label: "Fiches techniques des produits", required: true }],
    examples: ["Livrer en 30 jours au plus", "Fournir du matériel neuf, garanti 1 an", "Assurer le service après-vente en Guinée"],
  },
  Services: {
    docs: [...BASE_DOCS, { label: "Références de prestations similaires", required: false }],
    examples: ["Avoir réalisé au moins 2 prestations similaires", "Commencer dans les 15 jours après la signature", "Avoir une équipe basée en Guinée"],
  },
  Consultance: {
    docs: [...BASE_DOCS, { label: "CV des experts", required: true }, { label: "Références de missions similaires", required: false }],
    examples: ["Chef de mission avec au moins 5 ans d'expérience", "Avoir réalisé au moins 2 missions similaires", "Remettre le rapport final en français"],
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
  criteria: { label: "Une exigence au moins, et ce qui compte le plus", step: 2 },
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

// Une carte par sujet : titre à gauche, information courte à droite.
function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={`${CARD} min-w-0 p-4 sm:p-6`}>
      <div className="mb-4 flex min-h-7 items-center justify-between gap-3">
        <h2 className="font-sans! text-lg font-bold text-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

// Nom d'une pièce ou d'un critère : passe à la ligne au lieu d'être coupé sur téléphone.
function NameField({ label, value, placeholder, max = 160, onChange }: { label: string; value: string; placeholder: string; max?: number; onChange: (value: string) => void }) {
  return (
    <textarea
      aria-label={label}
      rows={1}
      value={value}
      maxLength={max}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
      className="block w-full min-w-0 flex-1 resize-none rounded-md bg-transparent px-2 py-2.5 text-[15px] font-semibold leading-snug text-ink [field-sizing:content] placeholder:font-normal placeholder:text-ink-soft"
    />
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
  // Type de marché choisi sur l'accueil, ou étape à reprendre choisie sur la carte d'un brouillon (« Continuer »).
  const start = useLocation().state as { procurementType?: string; step?: Step } | null;
  const [step, setStep] = useState<Step>(initial ? (start?.step ?? 1) : 1);
  // Reprise directe à l'étape 2 encore vide : mêmes listes proposées qu'en y passant depuis l'étape 1.
  const proposal = step === 2 && initial?.requiredDocs.length === 0 && initial.criteria.items.length === 0 ? PROPOSALS[initial.procurementType ?? ""] : undefined;
  const [saved, setSaved] = useState<IssuerTender | null>(initial ?? null);
  const [form, setForm] = useState({
    title: initial?.title ?? "",
    reference: initial?.reference ?? "",
    description: initial?.description ?? "",
    procurementType: initial ? (initial.procurementType ?? "") : (start?.procurementType ?? ""),
    sector: initial?.sector ?? "",
    region: initial?.region ?? "",
    date: initial?.deadlineAt?.slice(0, 10) ?? (step === 3 ? dayString(today() + 30) : ""),
  });
  const [docs, setDocs] = useState<RequiredDoc[]>(proposal?.docs ?? initial?.requiredDocs ?? []);
  const [criteria, setCriteria] = useState<Criteria>(initial?.criteria ?? { priority: null, items: [] });
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null); // choisie, pas encore envoyée
  const [pdf, setPdf] = useState<File | null>(null);
  const [busy, setBusy] = useState<"save" | "next" | "publish" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pdfInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => void (image && URL.revokeObjectURL(image.url)), [image]);

  const set = (values: Partial<typeof form>) => {
    setNotice(false);
    setForm((current) => ({ ...current, ...values }));
  };
  const imageSrc = image?.url ?? (saved ? tenderImageUrl(saved) : null);
  const documentName = pdf?.name ?? saved?.document?.name ?? null;
  const documentSize = pdf?.size ?? saved?.document?.size ?? 0;
  const filledCriteria: Criteria = { ...criteria, items: criteria.items.filter((c) => c.label.trim()) };
  // Exemples ajoutés d'un clic, jamais posés d'office : une exigence publiée engage l'émetteur.
  const examples = (PROPOSALS[form.procurementType]?.examples ?? []).filter((label) => !criteria.items.some((c) => c.label === label));
  const changeCriteria = (next: Criteria) => {
    setNotice(false);
    setCriteria(next);
  };
  const setItems = (items: Criteria["items"]) => changeCriteria({ ...criteria, items });

  async function save(date = form.date): Promise<IssuerTender> {
    if (form.title.trim().length < 10) {
      setStep(1);
      throw new Error("Écris un titre d'au moins 10 caractères.");
    }
    let tender = await saveIssuerTender(saved?.id ?? null, {
      title: form.title.trim(),
      reference: form.reference.trim() || null,
      description: form.description.trim(),
      procurementType: form.procurementType || null,
      sector: form.sector || null,
      region: form.region || null,
      deadlineAt: date || null, // date seule : le serveur ferme le dépôt à 23 h 59 ce jour-là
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
      if (next === 2 && docs.length === 0) {
        const proposal = PROPOSALS[form.procurementType];
        if (proposal) setDocs(proposal.docs);
      }
      // Première visite de l'étape 3 : 30 jours proposés, enregistrés tout de suite avec le brouillon.
      const date = next === 3 && !form.date ? dayString(today() + 30) : form.date;
      if (date !== form.date) set({ date });
      await save(date);
      setStep(next);
      window.scrollTo({ top: 0 });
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
    <TenderPreview
      org={org?.name ?? me.companyName ?? ""}
      logo={me.companyLogoUrl}
      verified={verified}
      image={imageSrc}
      title={form.title.trim()}
      description={form.description.trim()}
      region={form.region}
      sector={form.sector}
      type={form.procurementType}
      date={form.date}
      docs={docs.filter((d) => d.label.trim())}
      criteria={filledCriteria}
      hasDocument={Boolean(documentName)}
    />
  );

  return (
    <>
      <TenderHeader
        title={form.title.trim() || "Nouvel AO"}
        backTo="/app/emetteur/publications"
        sections={STEPS.map(({ n, label }) => ({ key: n, label, count: n === 2 ? docs.filter((d) => d.label.trim()).length : undefined }))}
        current={step}
        done={(n) => n < step}
        disabled={busy !== null}
        onSelect={go}
      />

      <div className="mt-5 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          {step === 1 && (
            <>
              <Section title="L'essentiel">
                <div className="space-y-5">
                  <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_11rem]">
                    <Labeled label="Titre" htmlFor="ao-title">
                      <input id="ao-title" className={FIELD} maxLength={300} placeholder="Fourniture de…" value={form.title} onChange={(e) => set({ title: e.target.value })} />
                    </Labeled>
                    <Labeled label="Ton n° interne" htmlFor="ao-reference">
                      <input id="ao-reference" className={FIELD} maxLength={80} placeholder="Facultatif" value={form.reference} onChange={(e) => set({ reference: e.target.value })} />
                    </Labeled>
                  </div>
                  <Labeled label="Description" htmlFor="ao-description">
                    <textarea
                      id="ao-description"
                      rows={5}
                      className={`${FIELD} block leading-relaxed`}
                      maxLength={20000}
                      value={form.description}
                      onChange={(e) => set({ description: e.target.value })}
                    />
                  </Labeled>
                </div>
              </Section>

              <Section title="Classement">
                <div className="space-y-5">
                  <div role="group" aria-label="Type de marché" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {lists.procurementTypes.map((type) => {
                      const Icon = TYPE_ICONS[type] ?? Tag;
                      const on = form.procurementType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          aria-pressed={on}
                          onClick={() => set({ procurementType: type })}
                          className={`flex min-h-14 min-w-0 cursor-pointer items-center gap-2 rounded-lg border-2 px-3 text-sm font-bold sm:flex-col sm:justify-center sm:py-3.5 ${on ? "border-lime bg-lime/10 text-ink" : "border-line bg-white text-ink-soft hover:border-lime"}`}
                        >
                          <Icon className={`h-5 w-5 shrink-0 ${on ? "text-lime-deep" : ""}`} aria-hidden="true" />
                          {type}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Labeled label="Secteur">
                      <Dropdown
                        variant="form"
                        label="Secteur"
                        placeholder="Choisir"
                        value={form.sector}
                        options={lists.sectors.map((v) => ({ value: v, label: v }))}
                        onChange={(sector) => set({ sector })}
                      />
                    </Labeled>
                    <Labeled label="Région">
                      <Dropdown
                        variant="form"
                        label="Région"
                        placeholder="Choisir"
                        value={form.region}
                        options={lists.regions.map((v) => ({ value: v, label: v === "National" ? "Toute la Guinée" : v }))}
                        onChange={(region) => set({ region })}
                      />
                    </Labeled>
                  </div>
                </div>
              </Section>

              <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
                <Section title="Image">
                  <ImageField
                    src={imageSrc}
                    logoUrl={me.companyLogoUrl}
                    onImage={(blob) => {
                      setNotice(false);
                      setImage({ blob, url: URL.createObjectURL(blob) });
                    }}
                  />
                </Section>
                <Section title="Dossier PDF">
                  {documentName ? (
                    <div className="flex aspect-[16/9] flex-col items-center justify-center rounded-lg border border-line bg-surface p-4 text-center">
                      <FileText className="h-8 w-8 shrink-0 text-lime-deep" aria-hidden="true" />
                      {pdf || !saved ? (
                        <span className="mt-2 line-clamp-2 break-all text-[15px] font-bold text-ink">{documentName}</span>
                      ) : (
                        <a href={tenderDocumentUrl(saved.id)} target="_blank" rel="noreferrer" className="mt-2 line-clamp-2 break-all text-[15px] font-bold text-ink underline">
                          {documentName}
                        </a>
                      )}
                      <span className="mt-0.5 text-sm text-ink-soft">{fileSize(documentSize)}</span>
                    </div>
                  ) : (
                    <button type="button" onClick={() => pdfInput.current?.click()} className={DROP}>
                      <Upload className="h-6 w-6" aria-hidden="true" />
                      Ajouter le PDF
                      <span className="text-xs font-normal text-ink-soft">10 Mo max.</span>
                    </button>
                  )}
                  {documentName && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" disabled={busy !== null} className={BTN_SMALL} onClick={() => pdfInput.current?.click()}>
                        Changer
                      </button>
                      <button type="button" disabled={busy !== null} className={BTN_SMALL} onClick={removePdf}>
                        Retirer
                      </button>
                    </div>
                  )}
                  <input ref={pdfInput} type="file" accept="application/pdf" onChange={pickPdf} className="hidden" aria-label="Dossier d'appel d'offres" />
                </Section>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <Section title="Pièces à fournir" aside={docs.length > 0 && <span className="text-sm font-semibold text-ink-soft">Obligatoire</span>}>
                <ul className="divide-y divide-line border-y border-line empty:hidden">
                  {docs.map((doc, index) => (
                    <li key={index} className="flex min-h-14 items-center gap-1 py-1.5">
                      <FileText className={`h-5 w-5 shrink-0 ${doc.required ? "text-lime-deep" : "text-ink-soft"}`} aria-hidden="true" />
                      <NameField label={`Pièce ${index + 1}`} value={doc.label} placeholder="Nom de la pièce" onChange={(label) => setDocs(docs.map((d, i) => (i === index ? { ...d, label } : d)))} />
                      <RemoveButton label={`Retirer ${doc.label || "la pièce"}`} onClick={() => setDocs(docs.filter((_, i) => i !== index))} />
                      <button
                        type="button"
                        role="switch"
                        aria-checked={doc.required}
                        aria-label={`${doc.label || "Pièce"} : obligatoire`}
                        onClick={() => setDocs(docs.map((d, i) => (i === index ? { ...d, required: !d.required } : d)))}
                        className="flex h-11 w-12 shrink-0 cursor-pointer items-center justify-end"
                      >
                        <span className={`flex h-6 w-10 items-center rounded-full p-0.5 transition ${doc.required ? "justify-end bg-[#4f7a22]" : "justify-start bg-[#a9b5a3]"}`}>
                          <span className="h-5 w-5 rounded-full bg-[#ffffff]" />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {docs.length < 20 && <AddButton onClick={() => setDocs([...docs, { label: "", required: true }])}>Ajouter une pièce</AddButton>}
              </Section>

              <Section title="Tes exigences">
                <p className="-mt-2 mb-3 text-[15px] text-ink-soft">Une phrase par exigence, la plus précise possible.</p>
                <ul className="divide-y divide-line border-y border-line empty:hidden">
                  {criteria.items.map((item, index) => {
                    const update = (values: Partial<typeof item>) => setItems(criteria.items.map((c, i) => (i === index ? { ...c, ...values } : c)));
                    return (
                      <li key={index} className="flex flex-wrap items-center gap-x-1 py-1.5 sm:flex-nowrap">
                        <span className="flex min-w-0 flex-1 basis-full items-center gap-1 sm:basis-0">
                          <NameField label={`Exigence ${index + 1}`} value={item.label} max={300} placeholder="Ex. : Livrer en 30 jours au plus" onChange={(label) => update({ label })} />
                          <RemoveButton label={`Retirer l'exigence ${index + 1}`} onClick={() => setItems(criteria.items.filter((_, i) => i !== index))} />
                        </span>
                        <span role="group" aria-label={`Exigence ${index + 1}`} className="mb-1 ml-2 flex shrink-0 rounded-lg bg-surface p-1 sm:mb-0 sm:ml-0">
                          {[true, false].map((required) => (
                            <button
                              key={String(required)}
                              type="button"
                              aria-pressed={item.required === required}
                              onClick={() => update({ required })}
                              className={`h-9 cursor-pointer rounded-md px-3 text-sm font-semibold transition ${item.required !== required ? "text-ink-soft hover:text-ink" : required ? "bg-[#4f7a22] text-[#ffffff]" : "bg-white text-ink shadow-sm dark:bg-[#2f4a35]"}`}
                            >
                              {required ? "Obligatoire" : "Un plus"}
                            </button>
                          ))}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {examples.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink-soft">Exemples</span>
                    {examples.map((label) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setItems([...criteria.items.filter((c) => c.label.trim()), { label, required: true }])}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-left text-sm font-semibold text-ink hover:bg-surface"
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0 text-lime-deep" aria-hidden="true" />
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {criteria.items.length < 20 && <AddButton onClick={() => setItems([...criteria.items, { label: "", required: true }])}>Ajouter une exigence</AddButton>}

                <fieldset className="mt-6 border-t border-line pt-5">
                  <legend className="float-left mb-3 w-full text-[15px] font-bold text-ink">Entre deux bonnes offres, qu'est-ce qui compte le plus ?</legend>
                  <div className="clear-both grid grid-cols-3 gap-2">
                    {(Object.keys(PRIORITY_LABELS) as Priority[]).map((key) => {
                      const on = criteria.priority === key;
                      return (
                        <label
                          key={key}
                          className={`flex min-h-12 cursor-pointer items-center justify-center rounded-lg border px-2 text-center text-[15px] font-semibold text-ink has-focus-visible:ring-2 has-focus-visible:ring-lime ${on ? "border-lime-deep bg-lime/15 ring-1 ring-lime-deep" : "border-line hover:bg-surface"}`}
                        >
                          <input type="radio" name="priority" className="sr-only" checked={on} onChange={() => changeCriteria({ ...criteria, priority: key })} />
                          {PRIORITY_LABELS[key]}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </Section>
            </>
          )}

          {step === 3 && (
            <PublicationStep date={form.date} onChange={set} balance={balance} missing={(saved?.missing ?? []).filter((key) => MISSING[key])} onFix={go} verified={verified} />
          )}

          {step === 3 && <div className="lg:hidden">{preview}</div>}

          {/* Toujours visible : au-dessus du menu du bas sur téléphone, en bas de l'écran sur ordinateur. */}
          <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 rounded-xl border border-line bg-white p-2.5 shadow-[0_6px_24px_rgb(22_33_26/0.12)] lg:bottom-4 sm:p-3">
            {error && (
              <div className="mb-2.5">
                <ErrorNote>{error}</ErrorNote>
              </div>
            )}
            <div className="flex items-center gap-2 sm:gap-2.5">
              {step > 1 && (
                <button type="button" aria-label="Étape précédente" disabled={busy !== null} className={`${BTN_LIGHT} px-3! sm:px-3.5!`} onClick={() => go((step - 1) as Step)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">Retour</span>
                </button>
              )}
              <button
                type="button"
                disabled={busy !== null}
                className={`${BTN_LIGHT} px-3! sm:px-3.5!`}
                onClick={() =>
                  run("save", async () => {
                    await save();
                    setNotice(true);
                  })
                }
              >
                {busy === "save" && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {notice && <Check className="h-4 w-4 text-lime-deep" aria-hidden="true" />}
                <span role="status">{notice ? "Enregistré" : "Enregistrer"}</span>
              </button>
              <span className="flex-1" />
              {step < 3 ? (
                <button type="button" disabled={busy !== null} className={`${BTN} px-3.5! sm:px-5!`} onClick={() => go((step + 1) as Step)}>
                  Continuer {busy === "next" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowRight className="hidden h-4 w-4 min-[360px]:block" aria-hidden="true" />}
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
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold ${confirmDelete ? "text-[#b3401f] dark:text-[#ff9d7d]" : "text-ink-soft hover:text-[#b3401f]"}`}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" /> {confirmDelete ? "Confirmer la suppression" : "Supprimer le brouillon"}
            </button>
          )}
        </div>
        <div className="sticky top-8 hidden lg:block">{preview}</div>
      </div>
    </>
  );
}

const DROP =
  "flex aspect-[16/9] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-[#a9b8a0] bg-surface px-4 text-[15px] font-bold text-lime-deep transition hover:border-lime dark:border-line";

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-surface hover:text-ink">
      <Trash2 className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-2 -mb-2 inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-[15px] font-bold text-lime-deep">
      <Plus className="h-4 w-4" aria-hidden="true" /> {children}
    </button>
  );
}

const costFor = (date: string) => Math.max(1, Math.ceil(Math.max(1, daysUntil(date)) / SLICE_DAYS)) * PUBLISH_COST;
const validDate = (date: string) => !!date && daysUntil(date) >= 2 && daysUntil(date) <= MAX_DAYS;

function PublicationStep({
  date,
  onChange,
  balance,
  missing,
  onFix,
  verified,
}: {
  date: string;
  onChange: (values: { date: string }) => void;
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
    <>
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

      <Section title="Calendrier">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
        <div className="mt-5">
          <Labeled label="Date limite de dépôt" htmlFor="ao-date">
            <input
              id="ao-date"
              type="date"
              className={`${FIELD} dark:[color-scheme:dark]`}
              min={dayString(today() + 2)}
              max={dayString(today() + MAX_DAYS)}
              value={date}
              onChange={(e) => onChange({ date: e.target.value })}
            />
          </Labeled>
        </div>
        {!ok && (
          <div className="mt-3">
            <ErrorNote>Choisis une date entre 2 et {MAX_DAYS} jours après aujourd'hui.</ErrorNote>
          </div>
        )}
        {ok && (
          <ol className="mt-6 grid gap-0 sm:grid-cols-3 sm:gap-3">
            {[
              { label: "Début des dépôts", value: "Dès la publication" },
              { label: "Fin des dépôts", value: `${formatDeadline(`${date} 23:59`)} inclus` },
              { label: "Tu ouvres les dossiers", value: "Le lendemain" },
            ].map((point, index, all) => (
              <li key={point.label} className="relative flex gap-3 pb-5 last:pb-0 sm:block sm:pb-0">
                {index < all.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[7px] top-4 w-0.5 bg-line sm:-right-3 sm:bottom-auto sm:left-4 sm:top-[7px] sm:h-0.5 sm:w-auto" />}
                <span aria-hidden="true" className={`relative mt-1 block h-4 w-4 shrink-0 rounded-full border-[3px] border-lime sm:mt-0 ${index === 1 ? "bg-lime" : "bg-white"}`} />
                <span className="min-w-0 sm:mt-2.5 sm:block">
                  <span className="block text-sm text-ink-soft">{point.label}</span>
                  <span className="block text-[15px] font-bold text-ink">{point.value}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </Section>

      {ok && balance !== null && after !== null && (
        <Section title="Récapitulatif">
          <dl className="space-y-3 text-[15px] text-ink">
            <div className="flex items-center justify-between gap-3">
              <dt>Solde actuel</dt>
              <dd>
                <Amount value={balance} coin={20} className="font-bold" />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt>Publication, {days} jours</dt>
              <dd>
                <Amount value={cost} sign="− " coin={20} className="font-bold" />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-dashed border-[#a9b8a0] pt-4 text-[17px] font-bold dark:border-line">
              <dt>{after >= 0 ? "Solde après publication" : "Il te manque"}</dt>
              <dd>
                <Amount value={Math.abs(after)} coin={26} className={`text-xl ${after < 0 ? "text-[#b3401f] dark:text-[#ff9d7d]" : ""}`} />
              </dd>
            </div>
          </dl>
        </Section>
      )}
    </>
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
      <button type="button" disabled className={`${BTN} px-3.5! sm:px-5!`}>
        Publier · bientôt
      </button>
    );
  }
  const short = validDate(date) && balance !== null ? costFor(date) - balance : 0;
  return (
    <button type="button" disabled={disabled || !verified || !validDate(date)} className={`${BTN} px-3.5! sm:px-5!`} onClick={() => (short > 0 ? onTopup(short) : onPublish())}>
      {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} {short > 0 ? "Recharger mon solde" : "Publier"}
    </button>
  );
}
