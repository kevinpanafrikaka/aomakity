import { useEffect, useState } from "react";
import { Frame } from "../lib/embedded";
import { DevicePushCard } from "../components/app/PushSettings";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronDown, LoaderCircle } from "lucide-react";
import { estimateWeeklyVolume, fetchAlerts, fetchMyFollows, fetchMyProfile, saveAlerts, sendTestAlert, setFollowNotify, type AlertsSettings, type MyFollow, type MyProfile } from "../lib/api";
import { getPushState, type PushState } from "../lib/push";

// « Réglages des alertes » (02/01/2027, accord de Kevin ; avant : « Mes messages ») : ouverte par le bouton « Réglages »
// de Notifications, plus dans les menus. Elle règle quand et où prévenir, et les suivis. Les secteurs et les régions se
// modifient seulement dans Organisation (« Ce que tu cherches »), qui met aussi les alertes à jour.
// Nakry (« pro ») n'est alerté que pour Conakry, Nimba (« entreprise ») pour toute la Guinée. Free ne reçoit rien.

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const QUICK_HOURS = [7, 8, 12, 18];

const hh = (h: number) => `${String(h).padStart(2, "0")}h00`;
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

function Block({ title, summary, open, onToggle, children }: { title: string; summary: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-white">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-5 py-3 text-left">
        <span className="min-w-0">
          <span className="block font-head text-lg font-bold text-ink">{title}</span>
          <span className="block truncate text-sm text-ink-soft">{summary}</span>
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-ink-soft transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <div className="border-t border-line px-5 pb-5 pt-4">{children}</div>}
    </section>
  );
}

export default function AlertesPage({ onBack }: { onBack: () => void }) {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [saved, setSaved] = useState<AlertsSettings>({ sectors: [], regions: [], digestHour: 8 });
  const [otherHour, setOtherHour] = useState(false);
  const [digestEmail, setDigestEmail] = useState(true);
  const [instantEmail, setInstantEmail] = useState(true);
  const [reportInApp, setReportInApp] = useState(true);
  const [followsInApp, setFollowsInApp] = useState(true);
  const [remindersInApp, setRemindersInApp] = useState(true);
  const [follows, setFollows] = useState<{ sources: MyFollow[]; buyers: MyFollow[] }>({ sources: [], buyers: [] });
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [exampleSent, setExampleSent] = useState(false);
  const [confirmExample, setConfirmExample] = useState(false);
  const [devicePush, setDevicePush] = useState<PushState | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [open, setOpen] = useState({ when: true, follows: false });
  const [volume, setVolume] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchMyProfile(), fetchAlerts().catch(() => null), fetchMyFollows().catch(() => null)])
      .then(([profile, alerts, myFollows]) => {
        if (cancelled) return;
        if (!profile) return navigate("/inscription", { replace: true });
        setMe(profile);
        if (alerts) {
          setExampleSent(alerts.exampleSent === true);
          setSaved({ sectors: alerts.sectors, regions: alerts.regions, digestHour: alerts.digestHour });
          setOtherHour(!QUICK_HOURS.includes(alerts.digestHour));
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
  const nakry = plan === "pro";
  const hour = saved.digestHour;

  useEffect(() => {
    void getPushState().then(setDevicePush);
  }, []);

  // Volume estimé d'après les secteurs et la zone suivis.
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    estimateWeeklyVolume(saved.sectors, nakry ? ["Conakry"] : saved.regions).then((n) => !cancelled && setVolume(n)).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [saved.sectors, saved.regions, nakry, loading]);

  const flags = { digestEmail, instantEmail, reportInApp, followsInApp, remindersInApp };

  // Tout s'applique tout de suite. Les secteurs et régions enregistrés sont renvoyés tels quels : le serveur réécrit tout.
  async function applyFlag(patch: Partial<typeof flags>, undo: () => void) {
    setMessage(null);
    try {
      await saveAlerts({ sectors: saved.sectors, regions: saved.regions, digestHour: saved.digestHour, ...flags, ...patch });
      setMessage({ kind: "ok", text: "Enregistré." });
    } catch (error) {
      undo();
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Impossible d'enregistrer. Réessaie." });
    }
  }

  function changeHour(next: number) {
    const before = saved.digestHour;
    if (next === before) return;
    setSaved((all) => ({ ...all, digestHour: next }));
    setMessage(null);
    saveAlerts({ ...saved, ...flags, digestHour: next })
      .then(() => setMessage({ kind: "ok", text: "Enregistré." }))
      .catch((error) => {
        setSaved((all) => ({ ...all, digestHour: before }));
        setMessage({ kind: "error", text: error instanceof Error ? error.message : "Impossible d'enregistrer. Réessaie." });
      });
  }

  async function handleTest() {
    setTesting(true);
    setMessage(null);
    try {
      const result = await sendTestAlert();
      setExampleSent(true);
      setConfirmExample(false);
      setMessage({
        kind: "ok",
        text: result.devices > 0 ? "Exemple envoyé dans ta cloche et sur ton appareil." : "Exemple envoyé dans ta cloche.",
      });
    } catch (error) {
      setConfirmExample(false);
      const text = error instanceof Error ? error.message : "Impossible d'envoyer l'exemple.";
      if (text.startsWith("Tu as déjà reçu")) setExampleSent(true);
      setMessage({ kind: "error", text });
    } finally {
      setTesting(false);
    }
  }

  const channels = [digestEmail && "par email", reportInApp && "dans la cloche"].filter(Boolean).join(" et ");
  const summaryRows: Array<[string, string]> = [
    ["Secteurs", saved.sectors.length === 0 ? "Aucun choisi" : saved.sectors.join(", ")],
    ["Régions", nakry ? "Conakry (forfait Nakry)" : saved.regions.length === 0 ? "Toute la Guinée" : saved.regions.join(", ")],
    ...(volume !== null ? ([["Volume", `Environ ${volume} appel${volume > 1 ? "s" : ""} d'offres par semaine`]] as Array<[string, string]>) : []),
  ];

  return (
    <Frame
      outerClass="min-h-screen bg-surface"
      header={
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <a href="/" className="inline-flex min-h-11 shrink-0 items-center">
            <img src="/brand/logo-sombre.png" alt="AOMakity" width={150} height={30} className="h-7 w-auto" />
          </a>
          <a href="/app" className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
            Retour au fil
          </a>
        </div>
      </header>
      }
      mainClass="mx-auto max-w-2xl px-4 pb-24 pt-6"
    >
        <button type="button" onClick={onBack} className="-ml-2 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 text-sm font-semibold text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Notifications
        </button>
        <h1 className="mt-1 font-head text-3xl font-bold text-ink">Réglages des alertes</h1>

        {loading ? (
          <div className="flex justify-center py-20">
            <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {plan === "free" && (
              <div className="rounded-xl bg-darker p-4 text-white">
                <p className="font-head text-lg font-bold">Les alertes sont réservées à Nakry et Nimba</p>
                <p className="mt-1 text-sm text-white/75">Tes choix sont gardés : ils serviront le jour où tu passes à Nakry ou Nimba.</p>
                <a href="/abonnement?plan=pro" className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-lime px-4 text-sm font-bold text-darker hover:opacity-90">
                  Voir les forfaits
                </a>
              </div>
            )}

            <section className="rounded-xl border border-line bg-white p-5" aria-label="Ce qui t'alerte">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-head text-lg font-bold text-ink">Ce qui t'alerte</h2>
                <a href="/app/organisation#recherche" className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm font-semibold text-ink hover:border-lime">Modifier</a>
              </div>
              <dl className="mt-3 divide-y divide-line">
                {summaryRows.map(([label, value]) => (
                  <div key={label} className="flex gap-4 py-2.5">
                    <dt className="w-20 shrink-0 text-sm text-ink-soft">{label}</dt>
                    <dd className="min-w-0 text-[15px] font-semibold text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
              {plan !== "free" && exampleSent && <p className="mt-3 border-t border-line pt-3 text-sm text-ink-soft">Tu as reçu ton exemple de notification : retrouve-le dans ta cloche.</p>}
              {plan !== "free" && !exampleSent && !confirmExample && (
                <button
                  type="button"
                  onClick={() => setConfirmExample(true)}
                  className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line bg-white px-4 text-sm font-semibold text-ink hover:border-lime"
                >
                  Envoyer un exemple
                </button>
              )}
              {plan !== "free" && !exampleSent && confirmExample && (
                <div className="mt-3 rounded-lg border border-line bg-surface p-3" role="alertdialog" aria-label="Confirmer l'envoi de l'exemple">
                  <p className="text-sm font-semibold text-ink">Tu ne pourras l'envoyer qu'une seule fois.</p>
                  <p className="mt-1 text-sm text-ink-soft">
                    Il arrivera dans ta cloche{devicePush === "on" ? " et sur cet appareil." : "."}
                    {devicePush !== "on" && devicePush !== null && " Les notifications de cet appareil ne sont pas activées : active-les d'abord (bloc « Quand et où ») pour le recevoir aussi ici."}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleTest}
                      disabled={testing}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-lime px-4 text-sm font-bold text-darker hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {testing && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      Envoyer maintenant
                    </button>
                    <button type="button" onClick={() => setConfirmExample(false)} disabled={testing} className="inline-flex min-h-10 cursor-pointer items-center rounded px-3 text-sm font-semibold text-ink-soft hover:text-ink">
                      Annuler
                    </button>
                  </div>
                </div>
              )}
            </section>

            <Block
              title="Quand et où"
              summary={plan === "free" ? `Rapport à ${hh(hour)}` : `Rapport à ${hh(hour)} · ${channels || "aucun canal"}`}
              open={open.when}
              onToggle={() => setOpen((o) => ({ ...o, when: !o.when }))}
            >
              <div className="-mt-4 mb-4 border-b border-line [&>div]:border-t-0"><DevicePushCard /></div>
              <h3 className="font-head text-base font-bold text-ink">Heure du rapport</h3>
              <p className="mt-1 text-sm text-ink-soft">
                Un rapport groupé avec les nouveaux appels d'offres, à l'heure de ton choix (heure de Guinée).
                {plan !== "free" && " En plus, tu reçois une alerte instantanée pour chaque nouvel appel d'offres qui te correspond."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Heure d'envoi">
                {QUICK_HOURS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={hour === h && !otherHour}
                    onClick={() => { setOtherHour(false); changeHour(h); }}
                    className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold ${hour === h && !otherHour ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink hover:border-lime"}`}
                  >
                    {h}h
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={otherHour}
                  onClick={() => setOtherHour(true)}
                  className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold ${otherHour ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink hover:border-lime"}`}
                >
                  Autre
                </button>
              </div>
              {otherHour && (
                <label className="mt-3 block">
                  <span className="sr-only">Autre heure d'envoi</span>
                  <select
                    value={hour}
                    onChange={(event) => changeHour(Number(event.target.value))}
                    className="h-11 cursor-pointer rounded-lg border border-line bg-white px-3 text-[15px] font-semibold text-ink focus:outline-2 focus:outline-lime"
                  >
                    {HOURS.map((h) => (
                      <option key={h} value={h}>{hh(h)}</option>
                    ))}
                  </select>
                </label>
              )}

              {plan !== "free" && (
                <div className="mt-5 divide-y divide-line border-t border-line">
                  <Switch checked={digestEmail} onChange={(v) => { setDigestEmail(v); void applyFlag({ digestEmail: v }, () => setDigestEmail(!v)); }} label="Rapport quotidien par email" hint="Un email groupé à l'heure choisie ci-dessus." />
                  <Switch checked={reportInApp} onChange={(v) => { setReportInApp(v); void applyFlag({ reportInApp: v }, () => setReportInApp(!v)); }} label="Rapport du jour dans la cloche" hint="La même liste, dans tes notifications." />
                  <Switch
                    checked={instantEmail}
                    onChange={(v) => { setInstantEmail(v); void applyFlag({ instantEmail: v }, () => setInstantEmail(!v)); }}
                    label="Alerte instantanée par email"
                    hint={plan === "pro" ? "Un email dès qu'un appel d'offres de Conakry correspond à tes secteurs." : "Un email dès qu'un appel d'offres correspond à tes secteurs et régions."}
                  />
                  <Switch checked={followsInApp} onChange={(v) => { setFollowsInApp(v); void applyFlag({ followsInApp: v }, () => setFollowsInApp(!v)); }} label="Sources et émetteurs suivis, dans la cloche" hint="Une notification pour chaque nouvel appel d'offres de ce que tu suis." />
                  <Switch checked={remindersInApp} onChange={(v) => { setRemindersInApp(v); void applyFlag({ remindersInApp: v }, () => setRemindersInApp(!v)); }} label="Rappel d'échéance de mes favoris" hint="Dans la cloche, le matin, quand un favori se termine dans les 3 jours." />
                </div>
              )}
            </Block>

            {plan !== "free" && (
              <Block
                title="Mes suivis"
                summary={follows.sources.length + follows.buyers.length === 0 ? "Rien de suivi pour le moment" : `${follows.sources.length} source${follows.sources.length > 1 ? "s" : ""} · ${follows.buyers.length} émetteur${follows.buyers.length > 1 ? "s" : ""}`}
                open={open.follows}
                onToggle={() => setOpen((o) => ({ ...o, follows: !o.follows }))}
              >
                <p className="text-sm text-ink-soft">Choisis, pour chaque source ou émetteur suivi, si tu veux être prévenu. Le changement est immédiat.</p>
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
                        hint={plan === "pro" ? "Source · appels d'offres de Conakry" : "Source"}
                        onChange={(v) => {
                          setFollows((all) => ({ ...all, sources: all.sources.map((x) => (x.slug === f.slug ? { ...x, notify: v } : x)) }));
                          void setFollowNotify("sources", f.slug, v).then(() => setMessage({ kind: "ok", text: "Enregistré." })).catch(() => setFollows((all) => ({ ...all, sources: all.sources.map((x) => (x.slug === f.slug ? { ...x, notify: !v } : x)) })));
                        }}
                      />
                    ))}
                    {follows.buyers.map((f) => (
                      <Switch
                        key={`b-${f.slug}`}
                        checked={f.notify}
                        label={f.name}
                        hint={plan === "pro" ? "Émetteur · appels d'offres de Conakry" : "Émetteur"}
                        onChange={(v) => {
                          setFollows((all) => ({ ...all, buyers: all.buyers.map((x) => (x.slug === f.slug ? { ...x, notify: v } : x)) }));
                          void setFollowNotify("buyers", f.slug, v).then(() => setMessage({ kind: "ok", text: "Enregistré." })).catch(() => setFollows((all) => ({ ...all, buyers: all.buyers.map((x) => (x.slug === f.slug ? { ...x, notify: !v } : x)) })));
                        }}
                      />
                    ))}
                  </div>
                )}
              </Block>
            )}

            {message && (
              <p
                role={message.kind === "error" ? "alert" : "status"}
                className={`rounded-md border px-3 py-2 text-sm ${message.kind === "error" ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950 dark:text-red-300" : "border-lime/40 bg-lime/10 text-ink"}`}
              >
                {message.text}
              </p>
            )}

          </div>
        )}
    </Frame>
  );
}
