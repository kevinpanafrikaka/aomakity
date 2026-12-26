import { useEffect, useMemo, useState } from "react";
import { planName } from "../lib/planNames";
import { Navigate, Routes, Route } from "react-router-dom";
import { appHref, leaveTo, siteHref } from "../lib/urls";
import { AlertTriangle, Banknote, FileText, Flag, Gift, Globe2, HeartPulse, MailWarning, ShieldCheck, Users as UsersIcon } from "lucide-react";
import AdminLayout from "../components/app/AdminLayout";
import SiteSettingsSection from "../components/app/SiteSettingsSection";
import IssuerReviewSection from "../components/app/IssuerReviewSection";
import { HERO_SECTION, HeroTiles, type HeroTile } from "../components/app/HeroParts";
import { cardTitle, buildAdminUsersSentence } from "../lib/greeting-cards";
import {
  createAdminPromoCode,
  decideAdminClaim,
  fetchAdminClaims,
  openAdminClaimDocument,
  fetchAdminBuyers,
  fetchAdminFirms,
  fetchAdminHealth,
  fetchAdminOverview,
  fetchAdminPromoCodes,
  fetchAdminReports,
  fetchAdminCompanies,
  fetchAdminAwards,
  type CompaniesResult,
  type AwardItem,
  fetchAdminSources,
  fetchAdminStats,
  fetchAdminSubscriptions,
  fetchAdminUsage,
  fetchAdminUsers,
  fetchMyProfile,
  logoutUser,
  toggleAdminSource,
  type AdminBuyer,
  type AdminFirm,
  type AdminOverview,
  type AdminClaim,
  type AdminPromoCode,
  type AdminReports,
  type AdminSource,
  type AdminSubscriptions,
  type AdminUsageRow,
  type AdminUser,
  type AdminWorkerHealth,
  type AdminWorkerStats,
  type MyProfile,
} from "../lib/api";

// Version admin (10/10/2026, demande de Kevin : « on a pas encore construit la version admin »). V1
// volontairement en lecture seule, sauf la case Sources (le bouton Actif/Inactif réutilise une action déjà en
// place côté serveur depuis avant cette session — voir collector/handlers/toggleSource.ts) : des listes qu'on
// n'avait nulle part ailleurs qu'une requête SQL directe, maintenant une page chacune.

const fmt = (iso: string | null) => (iso ? new Date(iso.replace(" ", "T") + "Z").toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "—");

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="font-head text-2xl font-bold text-ink">{children}</h1>;
}

function Loading() {
  return <div className="rounded-xl border border-line bg-white p-4 text-sm text-ink-soft">Chargement…</div>;
}

function ErrorBox({ message }: { message: string }) {
  return <div className="rounded-xl border border-line bg-white p-4 text-sm text-ink-soft">{message}</div>;
}

function Badge({ children, tone = "default" }: { children: React.ReactNode; tone?: "default" | "urgent" | "ok" }) {
  const cls = tone === "urgent" ? "bg-amber-100 text-amber-700" : tone === "ok" ? "bg-lime/15 text-lime-deep" : "bg-surface text-ink-soft";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>;
}

function DataTable<T>({
  columns,
  rows,
  rowKey,
  empty,
}: {
  columns: { key: string; label: string; render: (row: T) => React.ReactNode }[];
  rows: T[];
  rowKey: (row: T) => string;
  empty: string;
}) {
  if (rows.length === 0) return <ErrorBox message={empty} />;
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
            {columns.map((c) => (
              <th key={c.key} className="whitespace-nowrap px-3 py-2">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((c) => (
                <td key={c.key} className="whitespace-nowrap px-3 py-2 text-ink">
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tile({ label, value, sub, Icon, tone }: { label: string; value: number; sub?: string; Icon: React.ComponentType<{ className?: string }>; tone?: "urgent" }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <div className="flex items-center gap-2 text-ink-soft">
        <Icon className="h-4 w-4" aria-hidden="true" />
        <span className="text-sm font-semibold">{label}</span>
      </div>
      <div className={`mt-2 font-head text-3xl font-bold ${tone === "urgent" && value > 0 ? "text-amber-600" : "text-ink"}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-ink-soft">{sub}</div>}
    </div>
  );
}

function OverviewSection() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [health, setHealth] = useState<AdminWorkerHealth[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchAdminOverview(), fetchAdminHealth()])
      .then(([o, h]) => {
        setOverview(o);
        setHealth(h);
      })
      .catch(() => setError("Impossible de charger la vue d'ensemble."));
  }, []);

  const down = health?.filter((w) => w.status !== "up") ?? [];

  return (
    <div className="space-y-5">
      <SectionTitle>Vue d'ensemble</SectionTitle>
      {error && <ErrorBox message={error} />}
      {!overview && !error && <Loading />}
      {overview && (
        <>
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Fiches à valider</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Tile label="Entreprises à revoir" value={overview.firms.needsReview} Icon={Flag} tone="urgent" />
              <Tile label="Entreprises en brouillon" value={overview.firms.draft} sub={`sur ${overview.firms.total} fiches`} Icon={Flag} />
              <Tile label="Émetteurs en brouillon" value={overview.buyers.draft} sub={`sur ${overview.buyers.total} fiches`} Icon={Flag} />
              <Tile label="Demandes de vérification" value={overview.claims.pending} sub="documents RCCM à examiner" Icon={ShieldCheck} tone="urgent" />
            </div>
          </section>
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Signalements</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Tile label="Sur des entreprises" value={overview.reports.companies} Icon={AlertTriangle} tone="urgent" />
              <Tile label="Sur des émetteurs" value={overview.reports.buyers} Icon={AlertTriangle} tone="urgent" />
            </div>
          </section>
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Sources</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Tile label="Actives" value={overview.sources.active} sub={`sur ${overview.sources.total} sources`} Icon={Globe2} />
            </div>
          </section>
        </>
      )}
      <section>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Status</h2>
        {health && (
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            {down.length === 0 ? (
              <div className="flex items-center gap-2 p-4 text-sm text-ink">
                <HeartPulse className="h-4 w-4 text-lime" aria-hidden="true" /> Tous les workers surveillés répondent.
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {down.map((w) => (
                  <li key={w.worker_name} className="flex items-center justify-between p-3 text-sm">
                    <span className="font-semibold text-ink">{w.worker_name}</span>
                    <span className="text-amber-600">en panne · vérifié {fmt(w.checked_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

// Demandes de vérification d'une Page (13/10/2026) : documents RCCM des entreprises absentes de Telemo. Le document est
// privé : il s'ouvre avec le cookie de l'admin, jamais par une adresse publique. Un refus doit porter un motif, montré
// à la personne dans « Mon entreprise ».
function ClaimsSection({ emails }: { emails: Map<string, string> }) {
  const [claims, setClaims] = useState<AdminClaim[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refusing, setRefusing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  function load() {
    fetchAdminClaims("all")
      .then(setClaims)
      .catch(() => setError("Impossible de charger les demandes."));
  }
  useEffect(load, []);

  async function decide(id: string, approve: boolean) {
    setError(null);
    setBusy(id);
    try {
      await decideAdminClaim(id, approve, approve ? undefined : note);
      setRefusing(null);
      setNote("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer la décision.");
    } finally {
      setBusy(null);
    }
  }

  const pending = claims?.filter((c) => c.status === "pending_review") ?? [];
  const decided = claims?.filter((c) => c.status !== "pending_review").slice(0, 10) ?? [];

  return (
    <section>
      <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Demandes de vérification ({pending.length})</h2>
      {error && <ErrorBox message={error} />}
      {!claims && !error && <Loading />}
      {claims && pending.length === 0 && <ErrorBox message="Aucune demande en attente." />}
      <div className="space-y-3">
        {pending.map((c) => (
          <article key={c.id} className="rounded-xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-head text-lg font-bold text-ink">{c.company_name}</p>
                <p className="text-xs text-ink-soft">
                  {emails.get(c.user_id) ?? c.user_id} · {fmt(c.created_at)} · {c.target_firm_id ? "fiche existante" : "nouvelle entreprise"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAdminClaimDocument(c.id).catch(() => setError("Impossible d'ouvrir le document."))}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-ink hover:border-lime"
              >
                <FileText className="h-4 w-4" aria-hidden="true" /> Voir le document
              </button>
            </div>
            <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {(
                [
                  ["RCCM déclaré", c.declared?.regNumber],
                  ["NIF", c.declared?.nif],
                  ["Statut", c.declared?.orgType],
                  ["Site web", c.declared?.website],
                  ["Ville", c.declared?.city],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex gap-2">
                  <dt className="text-ink-soft">{label}</dt>
                  <dd className="font-semibold text-ink">{value || "—"}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-ink-soft">Vérifie que le numéro RCCM et le nom du document correspondent à ce qui est déclaré ci-dessus.</p>
            {refusing === c.id ? (
              <div className="mt-3 space-y-2">
                <label htmlFor={`note-${c.id}`} className="text-sm font-semibold text-ink">Motif du refus (montré à la personne)</label>
                <input
                  id={`note-${c.id}`}
                  value={note}
                  maxLength={300}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink focus:border-lime focus:outline-none"
                />
                <div className="flex gap-2">
                  <button type="button" disabled={busy === c.id} onClick={() => decide(c.id, false)} className="h-9 cursor-pointer rounded-full bg-amber-600 px-4 text-sm font-semibold text-white disabled:opacity-60">
                    Confirmer le refus
                  </button>
                  <button type="button" onClick={() => { setRefusing(null); setNote(""); }} className="h-9 cursor-pointer rounded-full px-4 text-sm font-semibold text-ink-soft hover:bg-surface">
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={busy === c.id} onClick={() => decide(c.id, true)} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-lime px-4 text-sm font-semibold text-darker disabled:opacity-60">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Approuver
                </button>
                <button type="button" onClick={() => setRefusing(c.id)} className="h-9 cursor-pointer rounded-full border border-line px-4 text-sm font-semibold text-ink hover:border-amber-600">
                  Refuser…
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
      {decided.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-soft">Dernières décisions</h3>
          <DataTable
            rows={decided}
            rowKey={(r) => r.id}
            empty=""
            columns={[
              { key: "name", label: "Entreprise", render: (r) => <span className="font-semibold">{r.company_name}</span> },
              { key: "user", label: "Compte", render: (r) => emails.get(r.user_id) ?? r.user_id },
              { key: "status", label: "Décision", render: (r) => (r.status === "verified" ? <Badge tone="ok">Approuvée</Badge> : <Badge tone="urgent">Refusée</Badge>) },
              { key: "note", label: "Motif", render: (r) => r.note ?? "—" },
              { key: "decided_at", label: "Le", render: (r) => fmt(r.decided_at) },
            ]}
          />
        </div>
      )}
    </section>
  );
}

function FichesSection() {
  const [firms, setFirms] = useState<AdminFirm[] | null>(null);
  const [buyers, setBuyers] = useState<AdminBuyer[] | null>(null);
  const [emails, setEmails] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Les emails des demandeurs sont un confort : si la liste des utilisateurs échoue, les fiches s'affichent quand même.
    Promise.all([fetchAdminFirms(), fetchAdminBuyers()])
      .then(([f, b]) => {
        setFirms(f);
        setBuyers(b);
      })
      .catch(() => setError("Impossible de charger les fiches."));
    fetchAdminUsers()
      .then((users) => setEmails(new Map(users.map((u) => [u.id, u.email]))))
      .catch(() => undefined);
  }, []);

  return (
    <div className="space-y-5">
      <SectionTitle>Fiches à valider</SectionTitle>
      {error && <ErrorBox message={error} />}
      <IssuerReviewSection emails={emails} />
      <ClaimsSection emails={emails} />
      <section>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Entreprises</h2>
        {!firms ? (
          <Loading />
        ) : (
          <DataTable
            rows={firms}
            rowKey={(r) => r.id}
            empty="Aucune fiche entreprise à revoir."
            columns={[
              { key: "name", label: "Nom", render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: "kind", label: "Type", render: (r) => r.kind },
              {
                key: "state",
                label: "État",
                render: (r) => (
                  <span className="flex gap-1">
                    {r.needs_review === 1 && <Badge tone="urgent">À revoir</Badge>}
                    {r.profile_public === 0 && <Badge>Brouillon</Badge>}
                    {r.verified === 1 && <Badge tone="ok">Vérifiée</Badge>}
                  </span>
                ),
              },
              { key: "created_at", label: "Créée", render: (r) => fmt(r.created_at) },
            ]}
          />
        )}
      </section>
      <section>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Émetteurs</h2>
        {!buyers ? (
          <Loading />
        ) : (
          <DataTable
            rows={buyers}
            rowKey={(r) => r.id}
            empty="Aucune fiche émetteur en brouillon."
            columns={[
              { key: "name", label: "Nom", render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: "kind", label: "Type", render: (r) => r.kind },
              { key: "verified", label: "Vérifiée", render: (r) => (r.verified === 1 ? <Badge tone="ok">Oui</Badge> : <Badge>Non</Badge>) },
              { key: "created_at", label: "Créée", render: (r) => fmt(r.created_at) },
            ]}
          />
        )}
      </section>
    </div>
  );
}

// Données collectées (24/12/2026, décision de Kevin) : entreprises (attributaires + inscrits Telemo) et attributions,
// masquées au public et gardées ici à des fins commerciales (prospection). Coordonnées : ne pas les republier.
function DonneesSection() {
  const [view, setView] = useState<"companies" | "awards">("companies");
  const [origin, setOrigin] = useState<"nationale" | "internationale">("nationale");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [companies, setCompanies] = useState<CompaniesResult | null>(null);
  const [awards, setAwards] = useState<{ items: AwardItem[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    const timer = setTimeout(() => {
      const query = q.trim().length >= 2 ? q.trim() : "";
      const job =
        view === "companies"
          ? fetchAdminCompanies({ origin, q: query, page }).then((r) => !cancelled && setCompanies(r))
          : fetchAdminAwards(page, query).then((r) => !cancelled && setAwards(r));
      job.catch(() => !cancelled && setError("Impossible de charger les données."));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [view, origin, q, page]);

  const total = view === "companies" ? companies?.pagination.total ?? 0 : awards?.total ?? 0;
  const pageSize = view === "companies" ? companies?.pagination.pageSize ?? 30 : 20;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pill = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm font-semibold ${active ? "bg-ink text-white" : "bg-surface text-ink-soft hover:text-ink"}`;
  const money = (n: number | null, c: string | null) => (n == null ? "—" : `${n.toLocaleString("fr-FR")} ${c ?? ""}`);

  return (
    <div className="space-y-4">
      <SectionTitle>Données collectées</SectionTitle>
      <p className="text-sm text-ink-soft">Masquées au public depuis le 24/12/2026. Usage interne et prospection seulement : les coordonnées ne doivent pas être republiées.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={pill(view === "companies")} onClick={() => { setView("companies"); setPage(1); }}>Entreprises</button>
        <button type="button" className={pill(view === "awards")} onClick={() => { setView("awards"); setPage(1); }}>Attributions</button>
        {view === "companies" && (
          <>
            <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
            <button type="button" className={pill(origin === "nationale")} onClick={() => { setOrigin("nationale"); setPage(1); }}>Nationales</button>
            <button type="button" className={pill(origin === "internationale")} onClick={() => { setOrigin("internationale"); setPage(1); }}>Internationales</button>
          </>
        )}
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          placeholder={view === "companies" ? "Nom ou n° d'immatriculation" : "Gagnant, émetteur ou objet"}
          className="ml-auto w-full rounded-lg border border-line bg-white px-3 py-2 text-sm sm:w-72"
        />
      </div>
      {error && <ErrorBox message={error} />}
      <p className="text-sm text-ink-soft">{total.toLocaleString("fr-FR")} résultat{total > 1 ? "s" : ""}</p>
      {view === "companies" && companies && (
        <DataTable
          rows={companies.companies}
          rowKey={(r) => r.id}
          empty="Aucune entreprise."
          columns={[
            { key: "name", label: "Nom", render: (r) => <span className="block max-w-xs whitespace-normal font-semibold">{r.name}</span> },
            { key: "kind", label: "Type", render: (r) => r.kind },
            { key: "reg", label: "Immatriculation", render: (r) => r.reg_number ?? "—" },
            { key: "city", label: "Ville", render: (r) => r.city ?? "—" },
            { key: "phone", label: "Téléphone", render: (r) => (r.phone ? <a className="text-lime-deep underline" href={`tel:${r.phone}`}>{r.phone}</a> : "—") },
            { key: "address", label: "Adresse", render: (r) => <span className="block max-w-xs whitespace-normal">{r.address ?? "—"}</span> },
            { key: "awards", label: "Marchés", render: (r) => r.awards_count || "—" },
            { key: "owner", label: "Page", render: (r) => (r.managed_by === "owner" ? <Badge tone="ok">Reprise</Badge> : <Badge>Collectée</Badge>) },
          ]}
        />
      )}
      {view === "awards" && awards && (
        <DataTable
          rows={awards.items}
          rowKey={(r) => r.notice_id}
          empty="Aucune attribution."
          columns={[
            { key: "winner", label: "Gagnant(s)", render: (r) => <span className="block max-w-xs whitespace-normal font-semibold">{r.lots.map((l) => (l.lot_label ? `${l.lot_label} : ${l.winner}` : l.winner)).join(" · ")}</span> },
            { key: "amount", label: "Montant", render: (r) => r.lots.map((l) => money(l.amount, l.currency)).join(" · ") },
            { key: "object", label: "Objet", render: (r) => <span className="block max-w-sm whitespace-normal">{r.object}</span> },
            { key: "buyer", label: "Émetteur", render: (r) => <span className="block max-w-xs whitespace-normal">{r.buyer ?? "—"}</span> },
            { key: "date", label: "Date", render: (r) => fmt(r.lots[0]?.awarded_at ?? r.published_at) },
            { key: "pdf", label: "Avis", render: (r) => (r.source_url ? <a className="text-lime-deep underline" href={r.source_url} target="_blank" rel="noreferrer">Ouvrir</a> : "—") },
          ]}
        />
      )}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-line px-3 py-1.5 disabled:opacity-40">Précédent</button>
          <span>Page {page} / {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-line px-3 py-1.5 disabled:opacity-40">Suivant</button>
        </div>
      )}
    </div>
  );
}

function SignalementsSection() {
  const [reports, setReports] = useState<AdminReports | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAdminReports()
      .then(setReports)
      .catch(() => setError("Impossible de charger les signalements."));
  }, []);

  return (
    <div className="space-y-5">
      <SectionTitle>Signalements</SectionTitle>
      {error && <ErrorBox message={error} />}
      {!reports && !error && <Loading />}
      {reports && (
        <>
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Sur des entreprises</h2>
            <DataTable
              rows={reports.companies}
              rowKey={(r) => String(r.id)}
              empty="Aucun signalement."
              columns={[
                { key: "target", label: "Entreprise", render: (r) => r.firm_name ?? r.company_id },
                { key: "message", label: "Message", render: (r) => <span className="block max-w-sm whitespace-normal">{r.message}</span> },
                { key: "created_at", label: "Reçu", render: (r) => fmt(r.created_at) },
              ]}
            />
          </section>
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Sur des émetteurs</h2>
            <DataTable
              rows={reports.buyers}
              rowKey={(r) => String(r.id)}
              empty="Aucun signalement."
              columns={[
                { key: "target", label: "Émetteur", render: (r) => r.buyer_name ?? r.buyer_id },
                { key: "message", label: "Message", render: (r) => <span className="block max-w-sm whitespace-normal">{r.message}</span> },
                { key: "created_at", label: "Reçu", render: (r) => fmt(r.created_at) },
              ]}
            />
          </section>
        </>
      )}
    </div>
  );
}

function SourcesSection() {
  const [sources, setSources] = useState<AdminSource[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);

  function load() {
    fetchAdminSources()
      .then(setSources)
      .catch(() => setError("Impossible de charger les sources."));
  }
  useEffect(load, []);

  async function handleToggle(id: string) {
    setToggling(id);
    try {
      const { active } = await toggleAdminSource(id);
      setSources((current) => current?.map((s) => (s.id === id ? { ...s, active } : s)) ?? null);
    } catch {
      setError("Le changement n'a pas pu être enregistré.");
    } finally {
      setToggling(null);
    }
  }

  return (
    <div className="space-y-5">
      <SectionTitle>Sources</SectionTitle>
      {error && <ErrorBox message={error} />}
      {!sources && !error && <Loading />}
      {sources && (
        <DataTable
          rows={sources}
          rowKey={(r) => r.id}
          empty="Aucune source."
          columns={[
            { key: "name", label: "Nom", render: (r) => <span className="font-semibold">{r.name}</span> },
            { key: "type", label: "Type", render: (r) => r.type },
            { key: "last_success_at", label: "Dernier succès", render: (r) => fmt(r.last_success_at) },
            {
              key: "active",
              label: "État",
              render: (r) => (
                <button
                  type="button"
                  onClick={() => handleToggle(r.id)}
                  disabled={toggling === r.id}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-50 ${r.active ? "bg-lime/15 text-lime-deep" : "bg-surface text-ink-soft"}`}
                >
                  {r.active ? "Active" : "Inactive"}
                </button>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}

// Carte d'en-tête (10/10/2026, demande de Kevin : « applique cette architecture » aux onglets admin, en
// commençant par Utilisateurs) — même principe que les cartes « Appels d'offres », « AOM Awards »... : salutation
// + phrase écrites d'avance (lib/greeting-cards.ts), tuiles qui sont de vrais filtres (pas une simple
// information), appliqués côté client puisque la liste entière (200 au plus) est déjà en mémoire.
function UtilisateursSection({ firstName }: { firstName: string | null }) {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "paying" | "unverified">("all");

  useEffect(() => {
    fetchAdminUsers()
      .then(setUsers)
      .catch(() => setError("Impossible de charger les utilisateurs."));
  }, []);

  const payants = users?.filter((u) => u.plan !== "free").length ?? 0;
  const nonVerifies = users?.filter((u) => u.email_verified === 0).length ?? 0;

  const filtered = useMemo(() => {
    if (!users) return [];
    if (filter === "paying") return users.filter((u) => u.plan !== "free");
    if (filter === "unverified") return users.filter((u) => u.email_verified === 0);
    return users;
  }, [users, filter]);

  const hour = new Date().getHours();
  const title = cardTitle(firstName, hour);
  const sentence = users ? buildAdminUsersSentence({ firstName, hour, total: users.length, payants, nonVerifies }) : "";

  const tiles: HeroTile[] = [
    { key: "all", icon: UsersIcon, value: users?.length, label: "tous", short: "tous", active: filter === "all", urgent: false, onClick: () => setFilter("all") },
    { key: "paying", icon: Banknote, value: payants, label: "payants", short: "payants", active: filter === "paying", urgent: false, onClick: () => setFilter("paying") },
    { key: "unverified", icon: MailWarning, value: nonVerifies, label: "non vérifiés", short: "non vérif.", active: filter === "unverified", urgent: nonVerifies > 0, onClick: () => setFilter("unverified") },
  ];

  return (
    <div className="space-y-5">
      <div className={HERO_SECTION}>
        <div className="px-4 pb-3 pt-4 sm:px-5">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft">
            <UsersIcon className="h-4 w-4 text-lime" aria-hidden="true" /> Utilisateurs
          </p>
          <h1 className="mt-1 font-head text-[28px] font-bold leading-tight text-ink">{title}</h1>
          {users && (
            <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">
              {sentence}
            </p>
          )}
        </div>
        <div className="px-4 pb-4 sm:px-5">
          <HeroTiles tiles={tiles} />
        </div>
      </div>
      {error && <ErrorBox message={error} />}
      {!users && !error && <Loading />}
      {users && (
        <DataTable
          rows={filtered}
          rowKey={(r) => r.id}
          empty="Aucun utilisateur ne correspond à ce filtre."
          columns={[
            { key: "name", label: "Nom", render: (r) => [r.first_name, r.last_name].filter(Boolean).join(" ") || "—" },
            { key: "email", label: "Email", render: (r) => r.email },
            { key: "plan", label: "Forfait", render: (r) => <span>{planName(r.plan)}</span> },
            {
              key: "state",
              label: "État",
              render: (r) => (
                <span className="flex gap-1">
                  {r.email_verified === 1 ? <Badge tone="ok">Vérifié</Badge> : <Badge>Non vérifié</Badge>}
                  {r.is_admin === 1 && <Badge tone="urgent">Admin</Badge>}
                </span>
              ),
            },
            { key: "created_at", label: "Inscrit", render: (r) => fmt(r.created_at) },
          ]}
        />
      )}
    </div>
  );
}

// Lien promotionnel (12/10/2026, option B, demande de Kevin : offrir le forfait Entreprise 2 mois à un
// consultant) ; réutilisable depuis le 13/10/2026 (phase de test jusqu'à fin novembre) : code choisi ou généré,
// nombre d'utilisations, date de fin fixe facultative. Le lien à envoyer est `{FRONTEND_URL}/abonnement?promo=<code>`
// (la page le vérifie, impose le forfait et remplace le paiement par une activation gratuite — voir AbonnementPage.tsx).
function PromoCodesSection({ emails }: { emails: Map<string, string> }) {
  const [codes, setCodes] = useState<AdminPromoCode[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<"pro" | "entreprise">("entreprise");
  const [durationDays, setDurationDays] = useState(60);
  const [note, setNote] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [maxUses, setMaxUses] = useState(1);
  const [endsOn, setEndsOn] = useState("");
  const [creating, setCreating] = useState(false);
  const [justCreated, setJustCreated] = useState<string | null>(null);

  function load() {
    fetchAdminPromoCodes()
      .then(setCodes)
      .catch(() => setError("Impossible de charger les codes promotionnels."));
  }
  useEffect(load, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const created = await createAdminPromoCode({
        plan,
        durationDays,
        note,
        maxUses,
        ...(customCode.trim() ? { code: customCode.trim() } : {}),
        ...(endsOn ? { endsOn } : {}),
      });
      setJustCreated(created.code);
      setNote("");
      setCustomCode("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de créer le code.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <section>
      <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Codes promotionnels</h2>
      <form onSubmit={handleCreate} className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-line bg-white p-4">
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-ink-soft">Forfait</span>
          <select
            value={plan}
            onChange={(e) => setPlan(e.target.value as "pro" | "entreprise")}
            className="rounded-lg border border-line bg-white px-2 py-1.5 text-ink focus:border-lime focus:outline-none"
          >
            <option value="entreprise">Nimba (entreprise)</option>
            <option value="pro">Nakry (pro)</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-ink-soft">Jusqu'au (facultatif)</span>
          <input type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className="rounded-lg border border-line bg-white px-2 py-1.5 text-ink placeholder:text-ink-soft/60 focus:border-lime focus:outline-none" />
        </label>
        {!endsOn && (
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-ink-soft">Durée (jours)</span>
            <input
              type="number"
              min={1}
              max={730}
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              className="w-24 rounded-lg border border-line bg-white px-2 py-1.5 text-ink placeholder:text-ink-soft/60 focus:border-lime focus:outline-none"
            />
          </label>
        )}
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-ink-soft">Utilisations</span>
          <input
            type="number"
            min={1}
            max={10000}
            value={maxUses}
            onChange={(e) => setMaxUses(Number(e.target.value))}
            className="w-24 rounded-lg border border-line bg-white px-2 py-1.5 text-ink placeholder:text-ink-soft/60 focus:border-lime focus:outline-none"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-ink-soft">Code (facultatif)</span>
          <input
            value={customCode}
            onChange={(e) => setCustomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            maxLength={16}
            placeholder="Ex. TESTNOV2026"
            className="w-36 font-mono rounded-lg border border-line bg-white px-2 py-1.5 text-ink placeholder:text-ink-soft/60 focus:border-lime focus:outline-none"
          />
        </label>
        <label className="min-w-[180px] flex-1 text-sm">
          <span className="mb-1 block font-semibold text-ink-soft">Note (ex. « Consultant X »)</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            className="w-full rounded-lg border border-line bg-white px-2 py-1.5 text-ink placeholder:text-ink-soft/60 focus:border-lime focus:outline-none"
          />
        </label>
        <button type="submit" disabled={creating} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-lime px-4 text-sm font-semibold text-darker disabled:opacity-60">
          <Gift className="h-4 w-4" aria-hidden="true" /> Générer
        </button>
      </form>
      {justCreated && (
        <p role="status" className="mb-4 rounded-xl border border-lime/40 bg-lime/10 p-3 text-sm text-ink">
          Code créé : <code className="font-mono font-bold">{justCreated}</code> — lien à envoyer :{" "}
          <code className="break-all font-mono">{`${window.location.origin}/abonnement?promo=${justCreated}`}</code>
        </p>
      )}
      {error && <ErrorBox message={error} />}
      {!codes && !error && <Loading />}
      {codes && (
        <DataTable
          rows={codes}
          rowKey={(r) => r.code}
          empty="Aucun code créé."
          columns={[
            { key: "code", label: "Code", render: (r) => <code className="font-mono font-bold">{r.code}</code> },
            { key: "plan", label: "Forfait", render: (r) => <span>{planName(r.plan)}</span> },
            { key: "duration", label: "Accès", render: (r) => (r.ends_at ? `jusqu'au ${fmt(r.ends_at)}` : `${r.duration_days} j`) },
            { key: "note", label: "Note", render: (r) => r.note ?? "—" },
            {
              key: "state",
              label: "Utilisations",
              render: (r) => {
                const expired = r.ends_at !== null && Date.parse(r.ends_at) <= Date.now();
                const full = r.uses >= r.max_uses;
                return (
                  <Badge tone={expired || full ? "default" : "ok"}>
                    {r.uses} / {r.max_uses}
                    {expired ? " · expiré" : full ? " · épuisé" : ""}
                  </Badge>
                );
              },
            },
            {
              key: "last",
              label: "Dernier compte",
              render: (r) => (r.last_user_id ? `${emails.get(r.last_user_id) ?? r.last_user_id} · ${fmt(r.last_redeemed_at)}` : "—"),
            },
          ]}
        />
      )}
    </section>
  );
}

function AbonnementsSection() {
  const [data, setData] = useState<AdminSubscriptions | null>(null);
  const [emails, setEmails] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchAdminSubscriptions(), fetchAdminUsers()])
      .then(([s, users]) => {
        setData(s);
        setEmails(new Map(users.map((u) => [u.id, u.email])));
      })
      .catch(() => setError("Impossible de charger les abonnements."));
  }, []);

  return (
    <div className="space-y-5">
      <SectionTitle>Abonnements</SectionTitle>
      {error && <ErrorBox message={error} />}
      {!data && !error && <Loading />}
      {data && (
        <>
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Abonnements</h2>
            <DataTable
              rows={data.subscriptions}
              rowKey={(r) => r.user_id}
              empty="Aucun abonnement."
              columns={[
                { key: "user", label: "Compte", render: (r) => emails.get(r.user_id) ?? r.user_id },
                { key: "plan", label: "Forfait", render: (r) => <span>{planName(r.plan)}</span> },
                {
                  key: "status",
                  label: "État",
                  render: (r) => <Badge tone={r.status === "active" ? "ok" : r.status === "cancelled" ? "default" : "urgent"}>{r.status}</Badge>,
                },
                { key: "current_period_end", label: "Jusqu'au", render: (r) => fmt(r.current_period_end) },
              ]}
            />
          </section>
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Transactions récentes</h2>
            <DataTable
              rows={data.transactions}
              rowKey={(r) => r.id}
              empty="Aucune transaction."
              columns={[
                { key: "user", label: "Compte", render: (r) => emails.get(r.user_id) ?? r.user_id },
                { key: "plan", label: "Forfait", render: (r) => <span>{planName(r.plan)}</span> },
                { key: "amount", label: "Montant", render: (r) => `${r.amount.toLocaleString("fr-FR")} ${r.currency}` },
                {
                  key: "status",
                  label: "État",
                  render: (r) => <Badge tone={r.status === "success" ? "ok" : r.status === "failed" ? "urgent" : "default"}>{r.status}</Badge>,
                },
                { key: "created_at", label: "Date", render: (r) => fmt(r.created_at) },
              ]}
            />
          </section>
          <PromoCodesSection emails={emails} />
        </>
      )}
    </div>
  );
}

function CoutIaSection() {
  const [usage, setUsage] = useState<AdminUsageRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAdminUsage()
      .then(setUsage)
      .catch(() => setError("Impossible de charger l'usage IA."));
  }, []);

  return (
    <div className="space-y-5">
      <SectionTitle>Coût IA</SectionTitle>
      <p className="text-sm text-ink-soft">Appels et jetons des 7 derniers jours, par modèle. Pas de montant en dollars : les tarifs varient trop selon le fournisseur pour afficher un chiffre fiable.</p>
      {error && <ErrorBox message={error} />}
      {!usage && !error && <Loading />}
      {usage && (
        <DataTable
          rows={usage}
          rowKey={(r) => `${r.model}:${r.caller}`}
          empty="Aucun appel IA cette semaine."
          columns={[
            { key: "model", label: "Modèle", render: (r) => <span className="font-semibold">{r.model}</span> },
            { key: "caller", label: "Appelant", render: (r) => r.caller },
            { key: "calls", label: "Appels", render: (r) => r.calls },
            { key: "cached", label: "Dont en cache", render: (r) => r.cachedCalls },
            { key: "prompt", label: "Jetons entrée", render: (r) => r.promptTokens.toLocaleString("fr-FR") },
            { key: "completion", label: "Jetons sortie", render: (r) => r.completionTokens.toLocaleString("fr-FR") },
          ]}
        />
      )}
    </div>
  );
}

function StatusSection() {
  const [health, setHealth] = useState<AdminWorkerHealth[] | null>(null);
  const [stats, setStats] = useState<AdminWorkerStats[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchAdminHealth(), fetchAdminStats()])
      .then(([h, s]) => {
        setHealth(h);
        setStats(s);
      })
      .catch(() => setError("Impossible de charger le status."));
  }, []);

  const eventsByWorker = new Map((stats ?? []).map((s) => [s.worker_name, s]));

  return (
    <div className="space-y-5">
      <SectionTitle>Status</SectionTitle>
      {error && <ErrorBox message={error} />}
      {!health && !error && <Loading />}
      {health && (
        <DataTable
          rows={health}
          rowKey={(r) => r.worker_name}
          empty="Aucun worker surveillé."
          columns={[
            { key: "name", label: "Worker", render: (r) => <span className="font-semibold">{r.worker_name}</span> },
            { key: "status", label: "État", render: (r) => <Badge tone={r.status === "up" ? "ok" : "urgent"}>{r.status === "up" ? "En ligne" : "En panne"}</Badge> },
            { key: "latency", label: "Latence", render: (r) => (r.latency_ms != null ? `${r.latency_ms} ms` : "—") },
            { key: "checked_at", label: "Vérifié", render: (r) => fmt(r.checked_at) },
            { key: "events", label: "Événements (7 j)", render: (r) => eventsByWorker.get(r.worker_name)?.event_count ?? 0 },
          ]}
        />
      )}
    </div>
  );
}

export default function AdminPage() {
  const [me, setMe] = useState<MyProfile | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchMyProfile()
      .then((profile) => {
        if (cancelled) return;
        // Pas connecté, ou connecté mais pas admin : l'entrée « Passer en mode admin » n'existe que pour les
        // comptes admin, donc arriver ici autrement n'est pas un usage normal — retour silencieux vers l'espace.
        if (!profile || !profile.isAdmin) leaveTo(appHref("/app"));
        else setMe(profile);
      })
      .catch(() => {
        if (!cancelled) leaveTo(appHref("/app"));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    await logoutUser().catch(() => undefined);
    leaveTo(siteHref("/"));
  }

  if (!me) return null;

  return (
    <AdminLayout me={me} onLogout={handleLogout}>
      <Routes>
        <Route path="" element={<OverviewSection />} />
        <Route path="fiches" element={<FichesSection />} />
        <Route path="signalements" element={<SignalementsSection />} />
        <Route path="donnees" element={<DonneesSection />} />
        <Route path="sources" element={<SourcesSection />} />
        <Route path="utilisateurs" element={<UtilisateursSection firstName={me.firstName} />} />
        <Route path="abonnements" element={<AbonnementsSection />} />
        <Route path="cout-ia" element={<CoutIaSection />} />
        <Route path="status" element={<StatusSection />} />
        <Route path="site" element={<SiteSettingsSection />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminLayout>
  );
}
