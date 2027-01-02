import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, ArrowUpRight, CircleAlert, LoaderCircle, RotateCcw, X, type LucideIcon } from "lucide-react";
import AomGiftBanner from "../components/app/AomGiftBanner";
import { Amount, PackGrid, Switch } from "../components/aom/Aom";
import PhoneField from "../components/PhoneField";
import { GNF_PER_AOM, PACKS, PUBLISH_COST, aom, gnf, type Pack } from "../lib/aom";
import {
  ApiCodeError,
  afterTopup,
  buyAom,
  fetchAomOrder,
  fetchSubscription,
  fetchWallet,
  rememberAfterTopup,
  setAutoRenew,
  subscribeWithAom,
  type AomMove,
  type AomReason,
  type Period,
  type SubscriptionInfo,
} from "../lib/api";
import { PLAN_AOM, PLAN_ZONES, periodLength, planName } from "../lib/planNames";

// « Mon solde » (27/12/2026, maquette validée par Kevin) : remplace « Mon abonnement ». Solde en AOM, forfait en cours et
// réabonnement automatique, recharge par Chariow, historique. Adresse /app/solde.
//   ?commande=<id> : retour de la page de paiement ;  ?besoin=<n> : AOM manquants, pour présélectionner le bon pack.

const POLL_MS = 3000;
const MAX_POLLS = 30;

const parseDate = (value: string) => new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
const dateFr = (value: string, year = true) =>
  parseDate(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC", ...(year ? { year: "numeric" } : {}) });

// `image` : icônes fournies par Kevin (30/12/2026), transparentes, réduites à 128 px.
const REASONS: Record<AomReason, { label: string; Icon: LucideIcon } | { label: string; image: string }> = {
  purchase: { label: "Recharge", image: "/aom/recharge.webp" },
  gift: { label: "Cadeau de lancement", image: "/brand/menu/cadeau.webp" },
  subscription: { label: "Forfait", Icon: ArrowUpRight },
  renewal: { label: "Réabonnement", Icon: ArrowUpRight },
  publish: { label: "Publication d'un appel d'offres", image: "/aom/publication.webp" },
  extend: { label: "Report de la date limite", image: "/aom/publication.webp" },
  refund: { label: "AOM rendus", Icon: RotateCcw },
};

const message = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

type OrderView = { state: "checking" | "credited" | "failed" | "late"; amount?: number };

function OrderStatus({ order }: { order: OrderView }) {
  const next = afterTopup();
  if (order.state === "checking")
    return (
      <p role="status" className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-white p-4 text-[15px] text-ink">
        <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-lime" aria-hidden="true" />
        On vérifie ton paiement. Cela prend quelques secondes.
      </p>
    );
  if (order.state === "credited")
    return (
      <div role="status" className="mb-4 rounded-2xl border border-lime/50 bg-lime/10 p-4 text-[15px] text-ink">
        <p>
          <b>Paiement confirmé.</b> {order.amount ? `${aom(order.amount)} AOM ont été ajoutés à ton solde.` : "Tes AOM sont sur ton solde."} Le reçu arrive par email.
        </p>
        {next && (
          <a href={next} onClick={() => rememberAfterTopup(null)} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg bg-lime px-4 font-bold text-darker hover:bg-lime-2">
            Continuer
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      </div>
    );
  return (
    <p role="status" className="mb-4 rounded-2xl border border-line bg-white p-4 text-[15px] text-ink">
      {order.state === "failed"
        ? "Le paiement n'a pas abouti. Tu peux réessayer ci-dessous."
        : "Ton paiement n'est pas encore confirmé. S'il a bien été fait, tes AOM arriveront tout seuls dans les minutes qui viennent : ne paie pas une deuxième fois."}
    </p>
  );
}

// Confirmation avant de retirer des AOM pour prolonger le forfait en cours.
function ExtendSheet({ sub, balance, requestId, onClose, onDone }: { sub: SubscriptionInfo; balance: number; requestId: string; onClose: () => void; onDone: (text: string) => void }) {
  const period: Period = sub.period ?? "monthly";
  const cost = PLAN_AOM[sub.plan][period];
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const length = periodLength(sub.plan, period);
  const missing = Math.max(0, cost - balance);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const result = await subscribeWithAom({ plan: sub.plan, period, autoRenew: auto, requestId });
      onDone(`${planName(result.plan)} est actif jusqu'au ${dateFr(result.periodEnd)}.`);
    } catch (err) {
      if (err instanceof ApiCodeError && err.code === "activation_pending") return onDone(err.message);
      setError(message(err, "Impossible de prolonger. Réessaie dans un instant."));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-darker/60 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="extend-title" onClick={(e) => e.stopPropagation()} className="relative w-full max-w-md rounded-t-3xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink sm:rounded-3xl">
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Fermer" className="absolute right-3 top-3 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-surface">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <h2 id="extend-title" className="pr-10 font-head text-2xl font-bold">
          Prolonger {planName(sub.plan)} de {length} ?
        </h2>
        <dl className="mt-5 space-y-3 text-[15px]">
          <div className="flex items-center justify-between"><dt className="text-ink-soft">Ton solde</dt><dd className="font-bold"><Amount value={balance} /></dd></div>
          <div className="flex items-center justify-between"><dt className="text-ink-soft">{planName(sub.plan)}, {length}</dt><dd className="font-bold"><Amount value={cost} sign="−" /></dd></div>
          {missing === 0 && (
            <div className="flex items-center justify-between border-t border-line pt-3"><dt className="font-bold">Il te restera</dt><dd className="font-head text-2xl font-bold"><Amount value={balance - cost} coin={40} /></dd></div>
          )}
        </dl>
        {missing > 0 ? (
          <>
            <p className="mt-4 rounded-xl bg-amber-100 px-3 py-2.5 text-[15px] text-darker">Il te manque {aom(missing)} AOM.</p>
            <a href="#recharger" onClick={onClose} className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-lime px-5 font-bold text-darker hover:bg-lime-2">Recharger</a>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm text-ink-soft">La nouvelle période commence après le {dateFr(sub.current_period_end)}.</p>
            <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl bg-surface p-4">
              <p className="text-[15px]"><b className="block">Réabonnement automatique</b><span className="text-sm text-ink-soft">{aom(cost)} AOM à chaque période, depuis ton solde.</span></p>
              <Switch on={auto} onChange={setAuto} label="Réabonnement automatique" />
            </div>
            {error && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <button type="button" disabled={busy} onClick={() => void pay()} className="mt-5 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-lime px-5 font-bold text-darker hover:bg-lime-2 disabled:cursor-wait disabled:opacity-60">
              {busy ? <LoaderCircle className="h-5 w-5 animate-spin" aria-label="En cours" /> : <>Payer <Amount value={cost} coin={32} /></>}
            </button>
          </>
        )}
        <a href="/abonnement" className="mt-2 inline-flex min-h-11 w-full items-center justify-center text-sm font-semibold text-ink-soft underline underline-offset-4 hover:text-ink">Changer de forfait ou de durée</a>
      </div>
    </div>
  );
}

// Côté émetteur (30/12/2026, accord de Kevin) : le prix d'une publication remplace le forfait, qui ne sert qu'aux soumissionnaires.
function PublishPrices() {
  return (
    <section aria-labelledby="publication" className="mt-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h2 id="publication" className="font-head text-xl font-bold text-ink">Publier un appel d'offres</h2>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <li key={n} className="flex flex-col items-center gap-2 rounded-xl bg-surface px-3 py-4 text-center">
            <span className="text-[15px] font-semibold text-ink-soft">{n * 15} jours</span>
            <Amount value={n * PUBLISH_COST} coin={30} className="font-head text-2xl font-bold leading-none text-ink" />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function SoldePage({ onPlanChange, issuer = false }: { onPlanChange?: () => void; issuer?: boolean }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const orderId = params.get("commande");
  const need = Number(params.get("besoin")) || 0;
  const [wallet, setWallet] = useState<{ balance: number; moves: AomMove[] } | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [order, setOrder] = useState<OrderView | null>(orderId ? { state: "checking" } : null);
  const [notice, setNotice] = useState<string | null>(params.get("forfait") === "1" ? "Ton forfait est actif." : null);
  const [pack, setPack] = useState<Pack>(() => PACKS.find((p) => p.total >= need && need > 0) ?? (need > 0 ? PACKS[PACKS.length - 1]! : PACKS[issuer ? 2 : 1]!)); // émetteur : le premier pack qui paie une publication (25 AOM)
  const [needPhone, setNeedPhone] = useState(false);
  const [phone, setPhone] = useState("");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [autoError, setAutoError] = useState<string | null>(null);
  const [extending, setExtending] = useState(false);
  // Gardé tant que la prolongation n'a pas réussi : rouvrir la fenêtre après une coupure réseau ne débite pas deux fois.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const load = useCallback(async () => {
    try {
      const [w, sub] = await Promise.all([fetchWallet(), fetchSubscription()]);
      setWallet(w);
      setSubscription(sub);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Retour de la page de paiement : la confirmation de Chariow peut arriver quelques secondes après le client.
  useEffect(() => {
    if (!orderId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let polls = 0;
    async function check() {
      try {
        const info = await fetchAomOrder(orderId as string);
        if (stopped) return;
        if (info.status === "credited" || info.status === "failed") {
          setOrder({ state: info.status, amount: info.units / 10 });
          if (info.status === "credited") void load();
          return;
        }
      } catch (err) {
        if (stopped) return;
        if (err instanceof ApiCodeError && err.code === "not_found") return setOrder(null);
      }
      if (++polls >= MAX_POLLS) return setOrder({ state: "late" });
      timer = setTimeout(() => void check(), POLL_MS);
    }
    setOrder({ state: "checking" });
    void check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [orderId, load]);

  const closeSheet = useCallback(() => setExtending(false), []);

  async function pay() {
    setPaying(true);
    setPayError(null);
    try {
      const { paymentUrl } = await buyAom(pack.base, needPhone ? phone : undefined);
      window.location.assign(paymentUrl);
    } catch (err) {
      if (err instanceof ApiCodeError && err.code === "phone_required") setNeedPhone(true);
      setPayError(message(err, "Impossible d'ouvrir le paiement. Réessaie dans un instant."));
      setPaying(false);
    }
  }

  async function toggleAuto(enabled: boolean) {
    setSwitching(true);
    setAutoError(null);
    try {
      await setAutoRenew(enabled);
      setSubscription(await fetchSubscription());
    } catch (err) {
      setAutoError(message(err, "Le réglage n'a pas été enregistré. Réessaie."));
    } finally {
      setSwitching(false);
    }
  }

  if (!wallet) {
    return loadError ? (
      <div role="alert" className="rounded-2xl border border-line bg-white p-6 text-center">
        <CircleAlert className="mx-auto h-6 w-6 text-ink-soft" aria-hidden="true" />
        <p className="mt-2 text-ink">Impossible de charger ton solde.</p>
        <button type="button" onClick={() => void load()} className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line px-4 text-sm font-bold text-ink hover:border-lime">Réessayer</button>
      </div>
    ) : (
      <div className="flex justify-center py-20"><LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" /></div>
    );
  }

  const running = subscription && subscription.status !== "expired" && Date.parse(subscription.current_period_end) > Date.now() ? subscription : null;
  const auto = running?.status === "active" && running.auto_renew === 1;
  const cost = running ? PLAN_AOM[running.plan][running.period ?? "monthly"] : 0;

  return (
    <div className="pb-6">
      <h1 className="sr-only">Mon solde AOM</h1>
      <AomGiftBanner onReceived={load} />
      {order && <OrderStatus order={order} />}
      {notice && <p role="status" className="mb-4 rounded-2xl border border-lime/50 bg-lime/10 p-4 text-[15px] font-semibold text-ink">{notice}</p>}

      <section className="relative overflow-hidden rounded-2xl border border-transparent bg-[radial-gradient(420px_300px_at_88%_40%,#54735a,#16211a_80%)] p-6 dark:border-line dark:bg-[radial-gradient(420px_300px_at_88%_40%,#5d7f63,#2b3a2f_80%)] text-[#fff] sm:p-7">
        <img src="/aom/coin-3d.webp" alt="" width={210} height={210} className="pointer-events-none absolute right-3 top-4 h-28 w-28 sm:right-5 sm:top-1/2 sm:h-[205px] sm:w-[205px] sm:-translate-y-1/2" />
        <p className="text-[15px] font-semibold text-[#fff]/75">Mon solde</p>
        <p className="mt-1 font-head text-[64px] font-bold leading-none tracking-tight">
          {aom(wallet.balance)}
          <span className="sr-only"> AOM</span>
        </p>
        <a href="#recharger" className="mt-8 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-lime-2 px-7 font-bold text-darker hover:bg-lime sm:w-auto">Recharger</a>
      </section>

      {issuer && <PublishPrices />}

      {/* Un émetteur ne voit le forfait que s'il en a un en cours (réabonnement à gérer). */}
      {(!issuer || running) && (
      <section aria-labelledby="forfait" className="mt-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="forfait" className="font-head text-xl font-bold text-ink">Forfait {planName(running?.plan)}</h2>
            <p className="mt-0.5 text-[15px] text-ink-soft">
              {running ? `${PLAN_ZONES[running.plan]} · actif jusqu'au ${dateFr(running.current_period_end)}` : "Recherche et résumés, sans alertes."}
            </p>
          </div>
          {running ? (
            <button type="button" onClick={() => setExtending(true)} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line px-4 text-sm font-bold text-ink hover:border-lime">Prolonger ou changer</button>
          ) : (
            <a href="/abonnement" className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm font-bold text-ink hover:border-lime">Choisir un forfait</a>
          )}
        </div>
        {running && (
          <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-surface p-4">
            <div>
              <p className="text-[15px] font-bold text-ink">Réabonnement automatique</p>
              <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">
                {auto
                  ? `Le ${dateFr(running.current_period_end, false)}, ${aom(cost)} AOM seront retirés de ton solde. On te prévient 3 jours avant.`
                  : `Ton forfait s'arrête le ${dateFr(running.current_period_end, false)}. Tes AOM restent sur ton solde.`}
              </p>
              {auto && wallet.balance < cost && (
                <p className="mt-1.5 text-sm font-semibold text-ink">Il te manque {aom(cost - wallet.balance)} AOM : sans recharge, rien n'est retiré et ton forfait s'arrête.</p>
              )}
              {autoError && <p role="alert" className="mt-1.5 text-sm text-red-700">{autoError}</p>}
            </div>
            <Switch on={auto} disabled={switching} onChange={(v) => void toggleAuto(v)} label="Réabonnement automatique" />
          </div>
        )}
      </section>
      )}

      <section id="recharger" aria-labelledby="recharge" className="mt-4 scroll-mt-20 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="recharge" className="font-head text-xl font-bold text-ink">Recharger</h2>
          <p className="text-sm text-ink-soft">1 AOM = {gnf(GNF_PER_AOM)} GNF</p>
        </div>
        <div className="mt-5"><PackGrid selected={pack} onSelect={setPack} /></div>
        {needPhone && (
          <div className="mt-5"><PhoneField payment value={phone} onChange={setPhone} label="Ton numéro Mobile Money" /></div>
        )}
        {payError && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{payError}</p>}
        <button type="button" disabled={paying} onClick={() => void pay()} className="mt-5 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-lime px-5 font-bold text-darker hover:bg-lime-2 disabled:cursor-wait disabled:opacity-60">
          {paying ? <LoaderCircle className="h-5 w-5 animate-spin" aria-label="Ouverture du paiement" /> : <>Payer {gnf(pack.price)} GNF<ArrowRight className="h-4 w-4" aria-hidden="true" /></>}
        </button>
      </section>

      {!issuer && (
      <section aria-labelledby="usage" className="mt-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <h2 id="usage" className="font-head text-xl font-bold text-ink">À quoi servent tes AOM</h2>
        <ul className="mt-3 divide-y divide-line">
          {[
            { name: "Nakry", text: "Alertes de Conakry, 1 mois", cost: PLAN_AOM.pro.monthly },
            { name: "Nimba", text: "Alertes de toute la Guinée, 1 mois", cost: PLAN_AOM.entreprise.monthly },
            { name: "Publier un appel d'offres", text: "15 jours en ligne", cost: PUBLISH_COST },
          ].map((row) => (
            <li key={row.name} className="flex items-center justify-between gap-4 py-3">
              <p className="text-[15px]"><b className="block text-ink">{row.name}</b><span className="text-sm text-ink-soft">{row.text}</span></p>
              <Amount value={row.cost} coin={32} className="text-[17px] font-bold text-ink" />
            </li>
          ))}
        </ul>
      </section>
      )}

      <section aria-labelledby="historique" className="mt-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <h2 id="historique" className="font-head text-xl font-bold text-ink">Historique</h2>
        {wallet.moves.length === 0 ? (
          <p className="mt-2 text-[15px] text-ink-soft">Aucun mouvement pour le moment. Tes recharges et tes dépenses apparaîtront ici.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {wallet.moves.map((row) => {
              const reason = REASONS[row.reason] ?? REASONS.refund;
              const plus = row.amount > 0;
              const detail = row.reason === "gift" ? null : row.label;
              return (
                <li key={row.id} className="flex items-center gap-3 py-3.5">
                  {"image" in reason ? (
                    <img src={reason.image} alt="" width={40} height={40} className="h-10 w-10 shrink-0 object-contain" />
                  ) : (
                    <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${plus ? "bg-lime/15 text-lime-deep" : "bg-surface text-ink-soft"}`}><reason.Icon className="h-5 w-5" aria-hidden="true" /></span>
                  )}
                  <p className="min-w-0 flex-1 text-[15px]">
                    <b className="block text-ink">{reason.label}</b>
                    <span className="block break-words text-sm text-ink-soft">{detail ? `${detail} · ` : ""}{dateFr(row.createdAt)}</span>
                  </p>
                  <Amount value={Math.abs(row.amount)} sign={plus ? "+" : "−"} className={`font-bold ${plus ? "text-lime-deep" : "text-ink"}`} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {extending && running && (
        <ExtendSheet
          sub={running}
          balance={wallet.balance}
          requestId={requestId}
          onClose={closeSheet}
          onDone={(text) => {
            setRequestId(crypto.randomUUID());
            setExtending(false);
            setNotice(text);
            navigate(window.location.pathname, { replace: true });
            window.scrollTo({ top: 0, behavior: "smooth" });
            void load();
            onPlanChange?.();
          }}
        />
      )}
    </div>
  );
}
