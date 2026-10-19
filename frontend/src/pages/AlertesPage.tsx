import { useEffect, useState } from "react";
import { Frame } from "../lib/embedded";
import { DevicePushCard } from "../components/app/PushSettings";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, LoaderCircle } from "lucide-react";
import { estimateWeeklyVolume, fetchAlerts, fetchMyFollows, fetchMyProfile, fetchTeam, saveAlerts, sendTestAlert, setFollowNotify, type AlertsSettings, type MyFollow, type MyProfile } from "../lib/api";
import { REGIONS, SECTORS } from "../lib/profileOptions";
import { getPushState, type PushState } from "../lib/push";

// « Mes alertes » : secteurs et régions suivis + heure du rapport quotidien. Pro : 3 secteurs et 2 régions ;
// Entreprise : illimité, avec en plus des alertes instantanées. Free peut choisir mais ne reçoit rien.
const LIMITS = { pro: { sectors: 3, regions: 2 } } as const;

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const QUICK_HOURS = [7, 8, 12, 18];

const hh = (h: number) => `${String(h).padStart(2, "0")}h00`;
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const listText = (items: string[], empty: string) => (items.length === 0 ? empty : items.length <= 2 ? items.join(", ") : `${items.slice(0, 2).join(", ")} +${items.length - 2}`);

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
        selected ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink hover:border-lime"
      }`}
    >
      {selected && <Check className="h-4 w-4 text-lime" aria-hidden="true" />}
      {label}
    </button>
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

export default function AlertesPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  // Valeurs enregistrées (secteurs, régions, heure) et brouillon : la barre « Enregistrer » n'apparaît que s'ils diffèrent.
  const [saved, setSaved] = useState<AlertsSettings>({ sectors: [], regions: [], digestHour: 8 });
  const [sectors, setSectors] = useState<string[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [hour, setHour] = useState(8);
  const [otherHour, setOtherHour] = useState(false);
  const [digestEmail, setDigestEmail] = useState(true);
  const [instantEmail, setInstantEmail] = useState(true);
  const [reportInApp, setReportInApp] = useState(true);
  const [followsInApp, setFollowsInApp] = useState(true);
  const [remindersInApp, setRemindersInApp] = useState(true);
  const [messagesPush, setMessagesPush] = useState(true);
  const [hasTeam, setHasTeam] = useState(false); // l'interrupteur « Messages d'équipe » n'a de sens que dans une équipe
  const [follows, setFollows] = useState<{ sources: MyFollow[]; buyers: MyFollow[] }>({ sources: [], buyers: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [exampleSent, setExampleSent] = useState(false);
  const [confirmExample, setConfirmExample] = useState(false);
  const [devicePush, setDevicePush] = useState<PushState | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [open, setOpen] = useState({ what: true, when: false, follows: false });
  const [volume, setVolume] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchMyProfile(), fetchAlerts().catch(() => null), fetchMyFollows().catch(() => null), fetchTeam().catch(() => null)])
      .then(([profile, alerts, myFollows, team]) => {
        if (cancelled) return;
        setHasTeam(!!team && team.role !== "none" && (team.role === "member" || (team.members?.length ?? 0) > 0));
        if (!profile) return navigate("/inscription", { replace: true });
        setMe(profile);
        if (alerts) {
          setExampleSent(alerts.exampleSent === true);
          setSaved({ sectors: alerts.sectors, regions: alerts.regions, digestHour: alerts.digestHour });
          setSectors(alerts.sectors);
          setRegions(alerts.regions);
          setHour(alerts.digestHour);
          setOtherHour(!QUICK_HOURS.includes(alerts.digestHour));
          setDigestEmail(alerts.digestEmail ?? true);
          setInstantEmail(alerts.instantEmail ?? true);
          setReportInApp(alerts.reportInApp ?? true);
          setFollowsInApp(alerts.followsInApp ?? true);
          setRemindersInApp(alerts.remindersInApp ?? true);
          setMessagesPush(alerts.messagesPush ?? true);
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
  const dirty = !same(sectors, saved.sectors) || !same(regions, saved.regions) || hour !== saved.digestHour;

  useEffect(() => {
    void getPushState().then(setDevicePush);
  }, []);

  // Volume estimé, recalculé (avec une courte attente) quand le choix change.
  const volumeKey = `${sectors.join("|")}#${regions.join("|")}`;
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    setVolume(null);
    const timer = setTimeout(() => {
      estimateWeeklyVolume(sectors, regions).then((n) => !cancelled && setVolume(n)).catch(() => undefined);
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volumeKey, loading]);

  // Avertissement si on quitte avec des changements non enregistrés (fermeture de l'onglet ou clic sur un lien de l'application).
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.getAttribute("href")?.startsWith("#")) return;
      if (!window.confirm("Tu as des changements non enregistrés. Quitter quand même ?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  const flags = { digestEmail, instantEmail, reportInApp, followsInApp, remindersInApp, messagesPush };

  // Les interrupteurs s'appliquent tout de suite : on renvoie les valeurs ENREGISTRÉES de secteurs/régions/heure (pas le brouillon).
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

  const toggle = (list: string[], setList: (v: string[]) => void, value: string, max: number) => {
    setMessage(null);
    setList(list.includes(value) ? list.filter((v) => v !== value) : list.length < max ? [...list, value] : list);
  };

  function copyProfile() {
    if (!me) return;
    const nextSectors = me.sectors.slice(0, maxSectors);
    const nextRegions = me.regions.slice(0, maxRegions);
    setSectors(nextSectors);
    setRegions(nextRegions);
    const cut = nextSectors.length < me.sectors.length || nextRegions.length < me.regions.length;
    setMessage({ kind: "ok", text: cut ? "Ton profil est copié, dans la limite de ton forfait. Enregistre pour valider." : "Ton profil est copié. Enregistre pour valider." });
  }

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    try {
      const result = await saveAlerts({ sectors, regions, digestHour: hour, ...flags });
      setSaved({ sectors: result.sectors, regions: result.regions, digestHour: result.digestHour });
      setMessage({ kind: "ok", text: plan === "free" ? "Préférences enregistrées. Passe en Pro pour recevoir les alertes." : "Alertes enregistrées." });
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Impossible d'enregistrer. Réessaie." });
    } finally {
      setSaving(false);
    }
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
  const summaryRows: Array<[string, string]> =
    plan === "free"
      ? [["Alertes", "Tes préférences sont prêtes pour le jour où tu passes en Pro."]]
      : [
          ["Rapport", channels ? `Chaque jour à ${hh(saved.digestHour)}, ${channels}` : "Désactivé"],
          ["Secteurs", saved.sectors.length === 0 ? "Aucun choisi" : saved.sectors.join(", ")],
          ["Régions", saved.regions.length === 0 ? "Aucune choisie" : saved.regions.join(", ")],
          ...(volume !== null && !dirty ? ([["Volume", `Environ ${volume} appel${volume > 1 ? "s" : ""} d'offres par semaine`]] as Array<[string, string]>) : []),
        ];

  const sectorsAtLimit = plan === "pro" && sectors.length >= maxSectors;
  const regionsAtLimit = plan === "pro" && regions.length >= maxRegions;

  return (
    <Frame
      outerClass="min-h-screen bg-surface"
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
          <div className="mt-6 space-y-4">
            {plan === "free" && (
              <div className="rounded-xl bg-darker p-4 text-white">
                <p className="font-head text-lg font-bold">Les alertes sont réservées à Pro et Entreprise</p>
                <p className="mt-1 text-sm text-white/75">Tu peux choisir tes préférences dès maintenant : elles seront prêtes le jour où tu passes en Pro.</p>
                <a href="/abonnement?plan=pro" className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-lime px-4 text-sm font-bold text-darker hover:opacity-90">
                  Voir Pro
                </a>
              </div>
            )}

            <section className="rounded-xl border border-line bg-white p-5" aria-label="Résumé de tes alertes">
              <h2 className="font-head text-lg font-bold text-ink">En résumé</h2>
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
              title="Quoi"
              summary={`${listText(sectors, "Aucun secteur")} · ${listText(regions, "Aucune région")}`}
              open={open.what}
              onToggle={() => setOpen((o) => ({ ...o, what: !o.what }))}
            >
              {me && (me.sectors.length > 0 || me.regions.length > 0) && (
                <button type="button" onClick={copyProfile} className="mb-4 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line bg-white px-4 text-sm font-semibold text-ink hover:border-lime">
                  Utiliser mon profil
                </button>
              )}

              <div className="flex items-baseline justify-between">
                <h3 className="font-head text-base font-bold text-ink">Secteurs</h3>
                <span className="text-sm font-semibold text-ink-soft">{plan === "pro" ? `${sectors.length} / ${maxSectors}` : sectors.length}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {SECTORS.map((sector) => (
                  <Chip key={sector} label={sector} selected={sectors.includes(sector)} disabled={sectors.length >= maxSectors} onClick={() => toggle(sectors, setSectors, sector, maxSectors)} />
                ))}
              </div>
              {sectorsAtLimit && (
                <p className="mt-3 text-sm text-ink-soft">
                  Forfait Pro : {LIMITS.pro.sectors} secteurs au maximum. Entreprise n'a pas de limite.{" "}
                  <a href="/abonnement?plan=entreprise" className="font-semibold text-ink underline underline-offset-4 hover:text-lime">Voir Entreprise</a>
                </p>
              )}

              <div className="mt-6 flex items-baseline justify-between">
                <h3 className="font-head text-base font-bold text-ink">Régions</h3>
                <span className="text-sm font-semibold text-ink-soft">{plan === "pro" ? `${regions.length} / ${maxRegions}` : regions.length}</span>
              </div>
              <p className="mt-1 text-sm text-ink-soft">Les appels d'offres à couverture nationale te sont toujours envoyés.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {REGIONS.map((region) => (
                  <Chip key={region} label={region} selected={regions.includes(region)} disabled={regions.length >= maxRegions} onClick={() => toggle(regions, setRegions, region, maxRegions)} />
                ))}
              </div>
              {regionsAtLimit && (
                <p className="mt-3 text-sm text-ink-soft">
                  Forfait Pro : {LIMITS.pro.regions} régions au maximum. Entreprise n'a pas de limite.{" "}
                  <a href="/abonnement?plan=entreprise" className="font-semibold text-ink underline underline-offset-4 hover:text-lime">Voir Entreprise</a>
                </p>
              )}
            </Block>

            <Block
              title="Quand et où"
              summary={plan === "free" ? `Rapport à ${hh(hour)}` : `Rapport à ${hh(hour)} · ${channels || "aucun canal"}`}
              open={open.when}
              onToggle={() => setOpen((o) => ({ ...o, when: !o.when }))}
            >
              <h3 className="font-head text-base font-bold text-ink">Heure du rapport</h3>
              <p className="mt-1 text-sm text-ink-soft">
                Un rapport groupé avec les nouveaux appels d'offres, à l'heure de ton choix (heure de Guinée).
                {plan === "entreprise" && " En plus, tu reçois une alerte instantanée pour chaque nouvel appel d'offres qui te correspond."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Heure d'envoi">
                {QUICK_HOURS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={hour === h && !otherHour}
                    onClick={() => { setHour(h); setOtherHour(false); setMessage(null); }}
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
                    onChange={(event) => { setHour(Number(event.target.value)); setMessage(null); }}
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
                    checked={plan === "entreprise" && instantEmail}
                    onChange={(v) => { setInstantEmail(v); void applyFlag({ instantEmail: v }, () => setInstantEmail(!v)); }}
                    disabled={plan !== "entreprise"}
                    label="Alerte instantanée par email"
                    hint={plan === "entreprise" ? "Un email dès qu'un appel d'offres correspond à tes secteurs et régions." : "Réservé au forfait Entreprise."}
                  />
                  <Switch checked={followsInApp} onChange={(v) => { setFollowsInApp(v); void applyFlag({ followsInApp: v }, () => setFollowsInApp(!v)); }} label="Sources et émetteurs suivis, dans la cloche" hint="Une notification pour chaque nouvel appel d'offres de ce que tu suis." />
                  <Switch checked={remindersInApp} onChange={(v) => { setRemindersInApp(v); void applyFlag({ remindersInApp: v }, () => setRemindersInApp(!v)); }} label="Rappel d'échéance de mes favoris" hint="Dans la cloche, le matin, quand un favori se termine dans les 3 jours." />
                </div>
              )}
              {hasTeam && (
                <div className={`divide-y divide-line ${plan === "free" ? "mt-5" : "border-t border-line"}`}>
                  <Switch checked={messagesPush} onChange={(v) => { setMessagesPush(v); void applyFlag({ messagesPush: v }, () => setMessagesPush(!v)); }} label="Messages d'équipe, sur l'appareil" hint="Une alerte quand un coéquipier t'écrit, une seule par conversation tant que tu ne l'as pas ouverte." />
                </div>
              )}
              <div className={plan === "free" && !hasTeam ? "mt-5" : ""}><DevicePushCard /></div>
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
                        hint="Source"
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
                        disabled={plan !== "entreprise"}
                        label={f.name}
                        hint={plan === "entreprise" ? "Émetteur" : "Émetteur · notification réservée au forfait Entreprise"}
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

            {dirty && (
              <div className="sticky bottom-20 z-20 flex items-center justify-between gap-3 rounded-xl bg-darker p-3 text-white shadow-lg lg:bottom-4">
                <span className="text-sm font-semibold">Changements non enregistrés</span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => { setSectors(saved.sectors); setRegions(saved.regions); setHour(saved.digestHour); setOtherHour(!QUICK_HOURS.includes(saved.digestHour)); setMessage(null); }}
                    className="inline-flex min-h-10 cursor-pointer items-center rounded px-3 text-sm font-semibold text-white/80 hover:text-white"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-lime px-5 text-sm font-bold text-darker hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    Enregistrer
                  </button>
                </span>
              </div>
            )}
          </div>
        )}
    </Frame>
  );
}
