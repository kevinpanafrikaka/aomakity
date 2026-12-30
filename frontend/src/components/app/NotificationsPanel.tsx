import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Bell, CheckCheck, ChevronRight, LoaderCircle, Settings } from "lucide-react";
import { NoticeIcon, OrgIcon } from "../icons/MenuImages";
import { SourceAvatar } from "../SourceBadge";
import TenderItem from "../TenderItem";
import { PushPrompt } from "./PushSettings";
import { alsoSourceProfiles, fetchInbox, fetchTenders, markInboxRead, type InboxItem, type SourceProfile, type TenderCard } from "../../lib/api";
import { daysUntil } from "../../lib/dates";

// Page « Notifications » (30/09/2026). S'affiche dans la colonne centrale à la place du fil : rapport du jour (Pro et Entreprise)
// et annonces d'AOMakity (tous les forfaits). Un clic sur une notification l'ouvre et la marque comme lue.

function relative(createdAt: string): string {
  const then = Date.parse(createdAt.replace(" ", "T") + "Z");
  if (Number.isNaN(then)) return "";
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 60) return minutes <= 1 ? "À l'instant" : `Il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Hier" : `Il y a ${days} j`;
}

type Filter = "all" | "unread" | "report" | "reminder" | "follow" | "application" | "evaluate" | "account" | "team" | "announcement";

const FILTERS: Array<{ key: Filter; label: string; test: (item: InboxItem) => boolean }> = [
  { key: "all", label: "Toutes", test: () => true },
  { key: "unread", label: "Non lues", test: (item) => !item.read },
  { key: "report", label: "Rapports", test: (item) => item.type === "report" },
  { key: "reminder", label: "Rappels", test: (item) => item.type === "reminder" },
  { key: "follow", label: "Suivis", test: (item) => item.type === "follow" },
  { key: "application", label: "Candidatures", test: (item) => item.type === "application" },
  { key: "evaluate", label: "À évaluer", test: (item) => item.type === "evaluate" },
  { key: "account", label: "Solde", test: (item) => item.type === "account" },
  { key: "team", label: "Équipe", test: (item) => item.type === "team" },
  { key: "announcement", label: "AOMakity", test: (item) => item.type === "announcement" },
];

const LABELS: Record<InboxItem["type"], string> = { report: "Rapport du jour", follow: "Suivi", reminder: "Rappel", application: "Candidature", evaluate: "À évaluer", account: "Solde", team: "Équipe", announcement: "AOMakity" };

function ItemIcon({ type }: { type: InboxItem["type"] }) {
  if (type === "account") return <img src="/aom/recharge.webp" alt="" width={36} height={36} className="h-9 w-9 shrink-0 object-contain" />;
  if (type === "team") return <OrgIcon name="effectif" className="h-9 w-9" />;
  return <NoticeIcon name={type === "report" ? "rapport" : type === "follow" ? "suivi" : type === "reminder" ? "rappel" : type === "application" ? "candidature" : type === "evaluate" ? "evaluer" : "annonce"} />;
}

// Messages sans appels d'offres à charger : leur texte se suffit.
const isMessage = (item: InboxItem) => !["report", "follow", "reminder"].includes(item.type);

// Titre de groupe : la liste est déjà triée du plus récent au plus ancien.
function dayGroup(createdAt: string): string {
  const then = new Date(createdAt.replace(" ", "T") + "Z");
  if (Number.isNaN(then.getTime())) return "Plus ancien";
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(new Date()) - start(then)) / 86_400_000);
  return days <= 0 ? "Aujourd'hui" : days === 1 ? "Hier" : "Plus ancien";
}

// Étiquette d'urgence d'un rappel, calculée à l'affichage à partir de la date limite (elle reste juste d'un jour à l'autre).
function deadlineTag(deadline?: string): { text: string; urgent: boolean } | null {
  const days = daysUntil(deadline ?? null);
  if (days === null) return null;
  if (days < 0) return { text: "Clôturé", urgent: false };
  if (days === 0) return { text: "Aujourd'hui", urgent: true };
  if (days === 1) return { text: "Demain", urgent: true };
  return { text: `Dans ${days} jours`, urgent: days <= 3 };
}

export default function NotificationsPanel({
  plan,
  query = "",
  sourceById,
  sourceNews,
  onOpenSources,
  onBack,
  onUnread,
  openId,
  onOpened,
  issuer = false,
}: {
  plan: "free" | "pro" | "entreprise";
  query?: string; // recherche de la barre du haut : filtre sur le titre et le texte
  sourceById: Map<string, SourceProfile>;
  sourceNews: number; // nouveaux AO dans les sources suivies (pastille historique de la cloche)
  onOpenSources: () => void;
  onBack: () => void;
  onUnread: (count: number) => void;
  openId?: string | null; // notification à ouvrir d'office (clic sur la notification de l'appareil)
  onOpened?: () => void;
  issuer?: boolean; // Espace émetteur : titre déjà dans la barre du haut, sans réglages ni forfaits de soumissionnaire
}) {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState(false);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [tenders, setTenders] = useState<TenderCard[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const refresh = useCallback(async () => {
    try {
      const data = await fetchInbox();
      setItems(data.items);
      onUnread(data.unread);
      setError(false);
    } catch {
      setError(true);
    }
  }, [onUnread]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const opened = items?.find((i) => i.id === openedId) ?? null;

  // Ouverture demandée par le clic sur une notification de l'appareil : dès que la liste est chargée, on ouvre celle-là (elle passe en lue).
  useEffect(() => {
    if (!openId || !items) return;
    const target = items.find((i) => i.id === openId);
    if (target) void open(target);
    onOpened?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, items]);

  useEffect(() => {
    if (!opened || isMessage(opened)) {
      setTenders(null);
      return;
    }
    let cancelled = false;
    setTenders(null);
    fetchTenders(1, 60, undefined, undefined, { ids: opened.tenderIds })
      .then((page) => {
        if (cancelled) return;
        // Urgences d'abord (échéance dans 7 jours ou moins), puis les autres du plus récent au plus ancien.
        const urgent = page.tenders.filter((t) => { const d = daysUntil(t.deadline_at); return d !== null && d <= 7; });
        const rest = page.tenders.filter((t) => !urgent.includes(t));
        setTenders([...urgent, ...rest]);
      })
      .catch(() => !cancelled && setTenders([]));
    return () => {
      cancelled = true;
    };
  }, [opened]);

  async function open(item: InboxItem) {
    setOpenedId(item.id);
    if (!item.read) {
      setItems((all) => all?.map((i) => (i.id === item.id ? { ...i, read: true } : i)) ?? null);
      await markInboxRead(item);
      void refresh();
    }
  }

  async function readAll() {
    setItems((all) => all?.map((i) => ({ ...i, read: true })) ?? null);
    await markInboxRead();
    void refresh();
  }

  const unread = items?.filter((i) => !i.read).length ?? 0;

  if (opened) {
    return (
      <div>
        <button type="button" onClick={() => setOpenedId(null)} className="mb-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded px-2 text-sm font-semibold text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Notifications
        </button>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-semibold text-ink-soft">{relative(opened.createdAt)}</p>
          <h2 className="mt-1 font-head text-xl font-bold text-ink">{opened.title}</h2>
          {opened.body && <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{opened.body}</p>}
          {opened.type !== "team" && opened.link && (
            <a href={issuer && opened.link === "/app/solde" ? "/app/emetteur/solde" : opened.link} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-lime px-4 text-sm font-bold text-darker hover:opacity-90">
              {opened.type === "account" ? "Voir mon solde" : opened.type === "application" ? "Voir mon dossier" : opened.type === "evaluate" ? "Voir les candidatures" : "Voir"}
            </a>
          )}
        </div>
        {!isMessage(opened) && (
          <div className="mt-3 space-y-4">
            {tenders === null && (
              <div className="flex justify-center py-8">
                <LoaderCircle className="h-7 w-7 animate-spin text-lime" aria-label="Chargement" />
              </div>
            )}
            {tenders?.length === 0 && <p className="rounded-xl border border-dashed border-line bg-white p-6 text-center text-sm text-ink-soft">Ces appels d'offres ne sont plus actifs.</p>}
            {tenders?.map((tender) => (
              <TenderItem key={tender.id} tender={tender} source={sourceById.get(tender.source)} alsoSources={alsoSourceProfiles(tender, sourceById)} onFollowChange={() => undefined} />
            ))}
          </div>
        )}
      </div>
    );
  }

  const readAllButton = unread > 0 && (
    <button type="button" onClick={() => void readAll()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-3 text-sm font-semibold text-ink-soft hover:bg-white hover:text-ink">
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Tout marquer comme lu</span>
              <span className="sm:hidden">Tout lire</span>
            </button>
  );

  return (
    <div>
      <div className={issuer ? "hidden" : "flex items-center justify-between gap-3"}>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onBack} aria-label="Retour" className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-white lg:hidden">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="font-head text-2xl font-bold text-ink">Notifications</h1>
        </div>
        <div className="flex items-center gap-1">
          {readAllButton}
          <a href="/app/alertes" aria-label="Réglages des notifications" title="Réglages des notifications" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-soft hover:bg-white hover:text-ink">
            <Settings className="h-5 w-5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {!issuer && items && items.length > 0 && (
        <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrer les notifications">
          {FILTERS.filter((f) => f.key === "all" || f.key === "unread" || items.some(f.test)).map((f) => {
            const count = f.key === "unread" ? items.filter(f.test).length : 0;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                aria-pressed={filter === f.key}
                className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold ${filter === f.key ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink hover:border-lime"}`}
              >
                {f.label}
                {count > 0 && <span className="rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-5 text-white">{count}</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* Espace émetteur : une seule barre arrondie, comme les filtres de « Suivi des AO ». */}
      {issuer && items && items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-white p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrer les notifications">
            {FILTERS.filter((f) => f.key === "all" || f.key === "unread" || items.some(f.test)).map((f) => (
              <button key={f.key} type="button" onClick={() => setFilter(f.key)} aria-pressed={filter === f.key} className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold ${filter === f.key ? "bg-darker text-[#ffffff] dark:bg-lime dark:text-darker" : "text-ink-soft hover:text-ink"}`}>
                {f.label}
                <span className={`rounded-full px-1.5 text-xs font-bold leading-5 ${filter === f.key ? "bg-[#ffffff]/20" : "bg-surface"}`}>{items.filter(f.test).length}</span>
              </button>
            ))}
          </div>
          {readAllButton}
        </div>
      )}

      <PushPrompt />

      {sourceNews > 0 && (
        <button type="button" onClick={onOpenSources} className="mt-3 flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-4 text-left hover:border-lime">
          <Bell className="h-5 w-5 shrink-0 text-lime" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-semibold text-ink">{sourceNews} nouveau{sourceNews > 1 ? "x" : ""} dans les sources que tu suis</span>
          <ChevronRight className="h-4 w-4 text-ink-soft" aria-hidden="true" />
        </button>
      )}

      {(() => {
        const active = FILTERS.find((f) => f.key === filter) ?? FILTERS[0]!;
        const needle = query.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const shown = (items ?? []).filter(active.test).filter((i) => needle.length < 2 || `${i.title} ${i.body ?? ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(needle));
        const groups: Array<{ label: string; list: InboxItem[] }> = [];
        for (const item of shown) {
          const label = dayGroup(item.createdAt);
          const last = groups[groups.length - 1];
          if (last && last.label === label) last.list.push(item);
          else groups.push({ label, list: [item] });
        }
        return (
          <>
            {groups.map((group) => (
              <section key={group.label} className="mt-4">
                <h2 className="px-1 text-xs font-bold uppercase tracking-wide text-ink-soft">{group.label}</h2>
                <ul className="mt-2 space-y-2">
                  {group.list.map((item) => {
                    const tag = item.type === "reminder" ? deadlineTag(item.meta?.deadline) : null;
                    const avatar = item.type === "follow" ? item.meta?.avatar : null;
                    return (
                      <li key={`${item.type}-${item.id}`}>
                        <button
                          type="button"
                          onClick={() => void open(item)}
                          className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-left hover:border-lime ${item.read ? "border-line bg-white" : "border-lime/50 bg-[#f6faf0] dark:bg-lime/10"}`}
                        >
                          {avatar ? (
                            <span className="mt-0.5 shrink-0">
                              <SourceAvatar source={avatar} size={40} />
                            </span>
                          ) : (
                            <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl dark:bg-[#ffffff]/10">
                              <ItemIcon type={item.type} />
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">{LABELS[item.type]}</span>
                              {tag && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${tag.urgent ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-line text-ink-soft"}`}>{tag.text}</span>}
                            </span>
                            <span className={`block text-[15px] text-ink ${item.read ? "font-semibold" : "font-bold"}`}>{item.title}</span>
                            {item.body && <span className="mt-0.5 line-clamp-2 block text-sm text-ink-soft">{item.body}</span>}
                            <span className="mt-1 block text-xs text-ink-soft">{relative(item.createdAt)}</span>
                          </span>
                          {!item.read && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-lime" aria-label="Non lue" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {items && items.length > 0 && shown.length === 0 && (
              <p className="mt-4 rounded-xl border border-dashed border-line bg-white p-6 text-center text-sm text-ink-soft">
                {filter === "unread" ? "Tout est lu." : "Aucune notification dans cette catégorie."}
              </p>
            )}
          </>
        );
      })()}

      {items === null && !error && (
        <div className="flex justify-center py-10">
          <LoaderCircle className="h-7 w-7 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )}
      {error && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950 dark:text-red-300">Impossible de charger les notifications. <button type="button" onClick={() => void refresh()} className="cursor-pointer font-semibold underline">Réessayer</button></p>}
      {items?.length === 0 && (
        <div className="mt-4 rounded-xl border border-dashed border-line bg-white p-8 text-center">
          <img src="/brand/notifications.webp" alt="" width={56} height={56} className="mx-auto mb-3 h-14 w-14 object-contain" />
          <p className="font-head text-lg font-bold text-ink">Rien pour le moment</p>
          {!issuer && (
          <>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-soft">
            {plan === "free"
              ? "Les nouveautés d'AOMakity apparaîtront ici. Avec le forfait Nakry, tu reçois aussi chaque jour un rapport des appels d'offres qui te correspondent."
              : "Ton rapport du jour apparaîtra ici quand de nouveaux appels d'offres correspondent à tes secteurs et régions (à régler dans Mes messages)."}
          </p>
          {plan === "free" ? (
            <a href="/abonnement?plan=pro" className="mt-4 inline-flex min-h-11 items-center px-4 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime">Voir Nakry</a>
          ) : (
            <a href="/alertes" className="mt-4 inline-flex min-h-11 items-center px-4 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime">Mes messages</a>
          )}
          </>
          )}
        </div>
      )}
    </div>
  );
}
