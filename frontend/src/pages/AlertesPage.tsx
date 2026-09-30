import { useEffect, useState } from "react";
import { Frame } from "../lib/embedded";
import { DevicePushCard } from "../components/app/PushSettings";
import { useNavigate } from "react-router-dom";
import { Check, LoaderCircle } from "lucide-react";
import { fetchAlerts, fetchMyFollows, fetchMyProfile, saveAlerts, setFollowNotify, type MyFollow, type MyProfile } from "../lib/api";
import { REGIONS, SECTORS } from "../lib/profileOptions";

// « Mes alertes » : secteurs et régions suivis + heure du rapport quotidien. Pro : 3 secteurs et 2 régions ;
// Entreprise : illimité, avec en plus des alertes instantanées. Free peut choisir mais ne reçoit rien.
const LIMITS = { pro: { sectors: 3, regions: 2 } } as const;

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start justify-between gap-4 py-3 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-sm text-ink-soft">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative mt-0.5 inline-block h-6 w-11 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-lime peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-lime"
      />
    </label>
  );
}

function Chip({ label, selected, disabled, onClick }: { label: string; selected: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      disabled={disabled && !selected}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
        selected ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-lime"
      }`}
    >
      {selected && <Check className="h-4 w-4 text-lime" aria-hidden="true" />}
      {label}
    </button>
  );
}

export default function AlertesPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [sectors, setSectors] = useState<string[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [hour, setHour] = useState(8);
  const [digestEmail, setDigestEmail] = useState(true);
  const [instantEmail, setInstantEmail] = useState(true);
  const [reportInApp, setReportInApp] = useState(true);
  const [followsInApp, setFollowsInApp] = useState(true);
  const [remindersInApp, setRemindersInApp] = useState(true);
  const [follows, setFollows] = useState<{ sources: MyFollow[]; buyers: MyFollow[] }>({ sources: [], buyers: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchMyProfile(), fetchAlerts().catch(() => null), fetchMyFollows().catch(() => null)])
      .then(([profile, alerts, myFollows]) => {
        if (cancelled) return;
        if (!profile) return navigate("/inscription", { replace: true });
        setMe(profile);
        if (alerts) {
          setSectors(alerts.sectors);
          setRegions(alerts.regions);
          setHour(alerts.digestHour);
          setDigestEmail(alerts.digestEmail ?? true);
          setInstantEmail(alerts.instantEmail ?? true);
          setReportInApp(alerts.reportInApp ?? true);
          setFollowsInApp(alerts.followsInApp ?? true);
          setRemindersInApp(alerts.remindersInApp ?? true);
        }
        if (myFollows) setFollows(myFollows);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setMessage({ kind: "error", text: "Impossible de charger tes alertes. Réessaie dans un instant." });
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const plan = me?.plan ?? "free";
  const maxSectors = plan === "pro" ? LIMITS.pro.sectors : Infinity;
  const maxRegions = plan === "pro" ? LIMITS.pro.regions : Infinity;

  const toggle = (list: string[], setList: (v: string[]) => void, value: string, max: number) => {
    setMessage(null);
    setList(list.includes(value) ? list.filter((v) => v !== value) : list.length < max ? [...list, value] : list);
  };

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    try {
      await saveAlerts({ sectors, regions, digestHour: hour, digestEmail, instantEmail, reportInApp, followsInApp, remindersInApp });
      setMessage({
        kind: "ok",
        text: plan === "free" ? "Préférences enregistrées. Passe en Pro pour recevoir les alertes." : "Alertes enregistrées.",
      });
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Impossible d'enregistrer. Réessaie." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Frame
      outerClass="min-h-screen bg-[#f0f3ee]"
      header={
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink">
            AOMakity<span className="text-lime">.</span>
          </a>
          <a href="/app" className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
            Retour au fil
          </a>
        </div>
      </header>
      }
      mainClass="mx-auto max-w-2xl px-4 pb-24 pt-6"
    >
        <h1 className="font-head text-3xl font-bold text-ink">Mes alertes</h1>
        <p className="mt-1.5 text-ink-soft">
          Choisis les secteurs et les régions qui t'intéressent. Tu reçois un appel d'offres seulement quand le secteur <strong>et</strong> la région correspondent.
        </p>

        {loading ? (
          <div className="flex justify-center py-20">
            <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {plan === "free" && (
              <div className="rounded-xl bg-darker p-4 text-white">
                <p className="font-head text-lg font-bold">Les alertes sont réservées à Pro et Entreprise</p>
                <p className="mt-1 text-sm text-white/75">Tu peux choisir tes préférences dès maintenant : elles seront prêtes le jour où tu passes en Pro.</p>
                <a href="/abonnement?plan=pro" className="mt-3 inline-flex min-h-10 items-center rounded bg-lime px-4 text-sm font-semibold text-ink hover:bg-[#9ccc65]">
                  Voir Pro
                </a>
              </div>
            )}

            <section className="rounded-xl border border-line bg-white p-5">
              <div className="flex items-baseline justify-between">
                <h2 className="font-head text-lg font-bold text-ink">Secteurs</h2>
                <span className="text-sm font-semibold text-ink-soft">{plan === "pro" ? `${sectors.length} / ${maxSectors}` : sectors.length}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {SECTORS.map((sector) => (
                  <Chip key={sector} label={sector} selected={sectors.includes(sector)} disabled={sectors.length >= maxSectors} onClick={() => toggle(sectors, setSectors, sector, maxSectors)} />
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-line bg-white p-5">
              <div className="flex items-baseline justify-between">
                <h2 className="font-head text-lg font-bold text-ink">Régions</h2>
                <span className="text-sm font-semibold text-ink-soft">{plan === "pro" ? `${regions.length} / ${maxRegions}` : regions.length}</span>
              </div>
              <p className="mt-1 text-sm text-ink-soft">Les appels d'offres à couverture nationale te sont toujours envoyés.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {REGIONS.map((region) => (
                  <Chip key={region} label={region} selected={regions.includes(region)} disabled={regions.length >= maxRegions} onClick={() => toggle(regions, setRegions, region, maxRegions)} />
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-line bg-white p-5">
              <h2 className="font-head text-lg font-bold text-ink">Rapport quotidien</h2>
              <p className="mt-1 text-sm text-ink-soft">
                Un email groupé avec les nouveaux appels d'offres, à l'heure de ton choix (heure de Guinée).
                {plan === "entreprise" && " En plus, tu reçois une alerte instantanée pour chaque nouvel appel d'offres qui te correspond."}
              </p>
              <label className="mt-3 block">
                <span className="sr-only">Heure d'envoi</span>
                <select
                  value={hour}
                  onChange={(event) => {
                    setHour(Number(event.target.value));
                    setMessage(null);
                  }}
                  className="h-11 cursor-pointer rounded-lg border border-line bg-white px-3 text-[15px] font-semibold text-ink focus:outline-2 focus:outline-lime"
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, "0")}h00
                    </option>
                  ))}
                </select>
              </label>
            </section>

            <DevicePushCard />

            {plan !== "free" && (
              <section className="rounded-xl border border-line bg-white p-5">
                <h2 className="font-head text-lg font-bold text-ink">Comment être prévenu</h2>
                <p className="mt-1 text-sm text-ink-soft">L'email et la cloche de l'application se règlent séparément.</p>
                <div className="mt-2 divide-y divide-line">
                  <Switch checked={digestEmail} onChange={(v) => { setDigestEmail(v); setMessage(null); }} label="Rapport quotidien par email" hint="Un email groupé à l'heure choisie ci-dessus." />
                  <Switch checked={reportInApp} onChange={(v) => { setReportInApp(v); setMessage(null); }} label="Rapport du jour dans la cloche" hint="La même liste, dans tes notifications." />
                  <Switch
                    checked={plan === "entreprise" && instantEmail}
                    onChange={(v) => { setInstantEmail(v); setMessage(null); }}
                    disabled={plan !== "entreprise"}
                    label="Alerte instantanée par email"
                    hint={plan === "entreprise" ? "Un email dès qu'un appel d'offres correspond à tes secteurs et régions." : "Réservé au forfait Entreprise."}
                  />
                  <Switch checked={followsInApp} onChange={(v) => { setFollowsInApp(v); setMessage(null); }} label="Sources et acheteurs suivis, dans la cloche" hint="Une notification pour chaque nouvel appel d'offres de ce que tu suis." />
                  <Switch checked={remindersInApp} onChange={(v) => { setRemindersInApp(v); setMessage(null); }} label="Rappel d'échéance de mes favoris" hint="Dans la cloche, le matin, quand un favori se termine dans les 3 jours." />
                </div>
              </section>
            )}

            {plan !== "free" && (
              <section className="rounded-xl border border-line bg-white p-5">
                <h2 className="font-head text-lg font-bold text-ink">Mes suivis</h2>
                <p className="mt-1 text-sm text-ink-soft">Choisis, pour chaque source ou acheteur suivi, si tu veux être prévenu. Le changement est immédiat.</p>
                {follows.sources.length + follows.buyers.length === 0 ? (
                  <p className="mt-3 text-sm text-ink-soft">
                    Tu ne suis rien pour le moment. <a href="/sources" className="font-semibold text-ink underline underline-offset-4 hover:text-lime">Choisir des sources à suivre</a>
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-line">
                    {follows.sources.map((f) => (
                      <Switch
                        key={`s-${f.slug}`}
                        checked={f.notify}
                        label={f.name}
                        hint="Source"
                        onChange={(v) => {
                          setFollows((all) => ({ ...all, sources: all.sources.map((x) => (x.slug === f.slug ? { ...x, notify: v } : x)) }));
                          void setFollowNotify("sources", f.slug, v).catch(() => setFollows((all) => ({ ...all, sources: all.sources.map((x) => (x.slug === f.slug ? { ...x, notify: !v } : x)) })));
                        }}
                      />
                    ))}
                    {follows.buyers.map((f) => (
                      <Switch
                        key={`b-${f.slug}`}
                        checked={f.notify}
                        disabled={plan !== "entreprise"}
                        label={f.name}
                        hint={plan === "entreprise" ? "Acheteur" : "Acheteur · notification réservée au forfait Entreprise"}
                        onChange={(v) => {
                          setFollows((all) => ({ ...all, buyers: all.buyers.map((x) => (x.slug === f.slug ? { ...x, notify: v } : x)) }));
                          void setFollowNotify("buyers", f.slug, v).catch(() => setFollows((all) => ({ ...all, buyers: all.buyers.map((x) => (x.slug === f.slug ? { ...x, notify: !v } : x)) })));
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {message && (
              <p
                role={message.kind === "error" ? "alert" : "status"}
                className={`rounded-md border px-3 py-2 text-sm ${message.kind === "error" ? "border-red-200 bg-red-50 text-red-700" : "border-lime/40 bg-lime/10 text-ink"}`}
              >
                {message.text}
              </p>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded bg-lime px-6 text-[16px] font-semibold text-ink hover:bg-[#9ccc65] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Enregistrer
            </button>
          </div>
        )}
    </Frame>
  );
}
