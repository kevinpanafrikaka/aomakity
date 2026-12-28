import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { fetchOrganisation } from "../lib/api";
import { ISSUER_KINDS, createIssuerOrg, type IssuerKind, type IssuerOrg } from "../lib/issuer";
import { BTN, CARD, ErrorNote, FIELD } from "./ui";

const kindFromNature = (nature: string): IssuerKind => (nature === "public" ? "public" : nature === "ong" ? "ong" : "prive");

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-bold text-ink">
        {label}
      </label>
      {children}
    </div>
  );
}

// Demandé une seule fois, avant le premier brouillon : les coordonnées affichées sur les avis. Préremplies avec
// « Organisation ». Le worker issuer approuve l'organisation dès que l'entreprise est vérifiée.
export default function RegisterForm({ onCreated }: { onCreated: (org: IssuerOrg) => void }) {
  const [form, setForm] = useState({ name: "", kind: "prive" as IssuerKind, email: "", website: "", city: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchOrganisation()
      .then(({ form: f }) => {
        if (cancelled) return;
        setForm((current) => ({
          name: current.name || f.name || "",
          kind: kindFromNature(f.nature ?? ""),
          email: current.email || f.proEmail || "",
          website: current.website || f.website || "",
          city: current.city || f.city || "",
        }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    let website = form.website.trim();
    if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
    setError(null);
    setBusy(true);
    try {
      onCreated(await createIssuerOrg({ ...form, name: form.name.trim(), email: form.email.trim(), website, city: form.city.trim() }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue. Réessaie.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={`${CARD} mx-auto max-w-2xl space-y-5 p-5 sm:p-7`}>
      <div className="text-center">
        <h2 className="font-head text-[24px] font-bold text-ink">Tes coordonnées d'émetteur</h2>
        <p className="mt-1.5 text-[15px] text-ink-soft">Elles apparaîtront sur tes appels d'offres.</p>
      </div>
      <Field id="org-name" label="Nom de l'organisation">
        <input id="org-name" className={FIELD} value={form.name} maxLength={160} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </Field>
      <Field id="org-kind" label="Type d'organisation">
        <select id="org-kind" className={FIELD} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as IssuerKind })}>
          {ISSUER_KINDS.map((kind) => (
            <option key={kind.value} value={kind.value}>
              {kind.label}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="org-email" label="Email de contact">
          <input id="org-email" type="email" autoComplete="email" className={FIELD} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field id="org-site" label="Site web">
          <input id="org-site" inputMode="url" placeholder="https://" className={FIELD} value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
        </Field>
      </div>
      <Field id="org-city" label="Ville du siège">
        <input id="org-city" className={FIELD} value={form.city} maxLength={80} onChange={(e) => setForm({ ...form, city: e.target.value })} />
      </Field>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={busy || form.name.trim().length < 3 || !form.email.trim()} className={`${BTN} w-full`}>
        {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />} Continuer
      </button>
    </form>
  );
}
