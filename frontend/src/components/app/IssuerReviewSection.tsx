import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { ISSUER_KINDS, fetchAdminIssuerOrgs, openAdminIssuerDocument, reviewAdminIssuerOrg, type AdminIssuerOrg } from "../../lib/issuer";

// Organisations émettrices à vérifier (26/12/2026). Demandes envoyées par documents, ou par un email professionnel qui
// n'est pas sur le domaine du site déclaré. Délai promis à l'émetteur : 24 h ouvrées. Un refus porte un motif, montré à
// l'émetteur dans son Espace émetteur.
const fmt = (iso: string | null) => (iso ? new Date(iso.replace(" ", "T") + (iso.endsWith("Z") ? "" : "Z")).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "—");
const kindLabel = (kind: string) => ISSUER_KINDS.find((k) => k.value === kind)?.label ?? kind;

export default function IssuerReviewSection({ emails }: { emails: Map<string, string> }) {
  const [orgs, setOrgs] = useState<AdminIssuerOrg[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refusing, setRefusing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  function load() {
    fetchAdminIssuerOrgs()
      .then(setOrgs)
      .catch(() => setError("Impossible de charger les organisations émettrices."));
  }
  useEffect(load, []);

  async function decide(id: string, decision: "approve" | "reject") {
    setError(null);
    setBusy(id);
    try {
      await reviewAdminIssuerOrg(id, decision, decision === "reject" ? note : undefined);
      setRefusing(null);
      setNote("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer la décision.");
    } finally {
      setBusy(null);
    }
  }

  const waiting = orgs?.filter((o) => o.verification.state === "review") ?? [];

  return (
    <section>
      <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Émetteurs à vérifier ({waiting.length})</h2>
      {error && <p className="mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {!orgs && !error && <p className="text-sm text-ink-soft">Chargement…</p>}
      {orgs && waiting.length === 0 && <p className="rounded-xl border border-line bg-white p-4 text-sm text-ink-soft">Aucune demande en attente.</p>}
      <div className="space-y-3">
        {waiting.map((o) => {
          const host = o.website ? o.website.replace(/^https?:\/\//, "").replace(/\/.*$/, "") : null;
          return (
            <article key={o.id} className="rounded-xl border border-line bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-head text-lg font-bold text-ink">{o.name}</p>
                  <p className="text-xs text-ink-soft">
                    {kindLabel(o.kind)} · {emails.get(o.createdBy) ?? o.createdBy} · demande du {fmt(o.verification.submittedAt)}
                  </p>
                </div>
                {o.verification.hasDocument && (
                  <button
                    type="button"
                    onClick={() => openAdminIssuerDocument(o.id).catch(() => setError("Impossible d'ouvrir le document."))}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-ink hover:border-lime"
                  >
                    <FileText className="h-4 w-4" aria-hidden="true" /> Voir le document
                  </button>
                )}
              </div>
              <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {(
                  [
                    ["Voie", o.verification.method === "email" ? "Email professionnel" : "Documents"],
                    ["Email confirmé", o.verification.email],
                    ["Site déclaré", host],
                    ["RCCM / agrément", o.verification.regNumber],
                    ["NIF", o.nif],
                    ["Ville", o.city],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="flex gap-2">
                    <dt className="text-ink-soft">{label}</dt>
                    <dd className="break-all font-semibold text-ink">{value || "—"}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-xs text-ink-soft">
                {o.verification.method === "email"
                  ? "L'adresse est confirmée par code mais n'est pas sur le domaine du site déclaré : vérifie que l'organisation existe et que ce domaine est bien le sien."
                  : "Vérifie que le numéro et le nom du document correspondent à l'organisation déclarée."}
              </p>
              {refusing === o.id ? (
                <div className="mt-3 space-y-2">
                  <label htmlFor={`issuer-note-${o.id}`} className="text-sm font-semibold text-ink">
                    Motif du refus (montré à l'émetteur)
                  </label>
                  <input
                    id={`issuer-note-${o.id}`}
                    value={note}
                    maxLength={300}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink focus:border-lime focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy === o.id || note.trim().length < 5}
                      onClick={() => decide(o.id, "reject")}
                      className="h-9 cursor-pointer rounded-full bg-amber-600 px-4 text-sm font-semibold text-white disabled:opacity-60"
                    >
                      Confirmer le refus
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRefusing(null);
                        setNote("");
                      }}
                      className="h-9 cursor-pointer rounded-full px-4 text-sm font-semibold text-ink-soft hover:bg-surface"
                    >
                      Annuler
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={busy === o.id}
                    onClick={() => decide(o.id, "approve")}
                    className="h-9 cursor-pointer rounded-full bg-lime px-4 text-sm font-semibold text-ink disabled:opacity-60"
                  >
                    Valider
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefusing(o.id)}
                    className="h-9 cursor-pointer rounded-full border border-line px-4 text-sm font-semibold text-ink hover:border-amber-600"
                  >
                    Refuser
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
