import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Bell, Bookmark, CalendarClock, CheckCheck, ChevronRight, LoaderCircle, Lock, Megaphone, Rss, Settings, UserPlus } from "lucide-react";
import { SourceAvatar } from "../SourceBadge";
import TenderItem from "../TenderItem";
import VerifiedBadge from "../icons/VerifiedBadge";
import { Avatar, avatarOf } from "../ChatAvatar";
import { routeOf, shortStamp } from "../ConversationList";
import { PushPrompt } from "./PushSettings";
import { alsoSourceProfiles, fetchConversations, fetchInbox, fetchTenders, markInboxRead, type ChatTeam, type ConversationInfo, type InboxItem, type SourceProfile, type TenderCard } from "../../lib/api";
import { daysUntil } from "../../lib/dates";
import { buildThreads, deadlineTag, threadKeyOfItem, threadMatches, type Filter, type Thread } from "../../lib/inboxThreads";

// Page « Notifications » (30/09/2026), refaite façon liste de conversations WhatsApp le 20/10/2026 : une ligne par fil (discussion d'équipe,
// source ou émetteur suivi, rapport du jour, rappels de favoris, événements d'équipe, annonces d'AOMakity), la plus récemment active en haut.
// Un clic sur une discussion ouvre la messagerie ; sur un autre fil, la liste de ses notifications ; sur une notification, son détail
// (elle passe alors en lue).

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

// Cinq boutons fixes (20/10/2026, demande de Kevin), toujours visibles : « Alertes » = fils des rappels d'échéance de favoris et des sources
// et émetteurs suivis ; « Rapports » = rapport du jour ; « Équipe » = discussions + événements (arrivées, départs, forfait). Les annonces
// d'AOMakity (et tout futur type) n'ont pas de bouton : on les voit sous « Toutes » et « Non lus ».
const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "Toutes" },
  { key: "unread", label: "Non lus" },
  { key: "alert", label: "Alertes" },
  { key: "report", label: "Rapports" },
  { key: "team", label: "Équipe" },
];

// Titre de groupe : la liste est déjà triée du plus récent au plus ancien.
function dayGroup(createdAt: string): string {
  const then = new Date(createdAt.replace(" ", "T") + "Z");
  if (Number.isNaN(then.getTime())) return "Plus ancien";
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(new Date()) - start(then)) / 86_400_000);
  return days <= 0 ? "Aujourd'hui" : days === 1 ? "Hier" : "Plus ancien";
}

const norm = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const CARD = "rounded-2xl border border-line bg-white shadow-[0_2px_24px_rgba(22,33,26,0.05)]";

// Illustrations des fils « système » (20/10/2026, images fournies par Kevin, 192 px dans public/notif/) : le rapport du jour, les rappels
// de favoris, les événements de l'équipe et les annonces d'AOMakity. Si l'image ne charge pas, on retombe sur le pictogramme.
const THREAD_PICTURES: Partial<Record<Thread["kind"], string>> = {
  report: "/notif/rapport-du-jour.webp",
  team: "/notif/equipe-evenements.webp",
  reminder: "/notif/rappels-favoris.webp",
  announcement: "/notif/annonces.webp",
};

function PictureOrIcon({ src, size, className, children }: { src?: string; size: number; className: string; children: ReactNode }) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    return <img src={src} alt="" aria-hidden="true" width={size} height={size} onError={() => setBroken(true)} style={{ width: size, height: size }} className="shrink-0 rounded-full border border-line bg-darker object-cover" />;
  }
  return (
    <span style={{ width: size, height: size }} aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full ${className}`}>
      {children}
    </span>
  );
}

// Rond d'un fil : photo ou logo de la discussion / de la source, sinon une illustration ou un pictogramme selon le type.
function ThreadAvatar({ thread, team, size = 48 }: { thread: Thread; team: ChatTeam | null; size?: number }) {
  if (thread.kind === "chat" && thread.chat) return <Avatar name={thread.name} src={team ? avatarOf(thread.chat, team) : null} team={thread.chat.kind === "team"} />;
  if (thread.kind === "follow" && thread.avatar) return <SourceAvatar source={thread.avatar} size={size} />;
  const Icon = thread.kind === "report" ? CalendarClock : thread.kind === "reminder" ? Bookmark : thread.kind === "team" ? UserPlus : thread.kind === "announcement" ? Megaphone : Rss;
  const dark = thread.kind === "announcement" || thread.kind === "team";
  return (
    <PictureOrIcon src={THREAD_PICTURES[thread.kind]} size={size} className={dark ? "bg-darker text-lime" : "bg-surface text-lime"}>
      <Icon className="h-5 w-5" />
    </PictureOrIcon>
  );
}

function ThreadRow({ thread, team, onOpen }: { thread: Thread; team: ChatTeam | null; onOpen: () => void }) {
  const unread = thread.unread > 0;
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex min-h-[72px] w-full cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-surface">
        <ThreadAvatar thread={thread} team={team} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`flex min-w-0 items-center gap-1 text-[15px] text-ink ${unread ? "font-bold" : "font-semibold"}`}>
              <span className="truncate">{thread.name}</span>
              {thread.kind === "announcement" && <VerifiedBadge className="h-4 w-4 shrink-0" />}
            </span>
            {thread.at !== null && <span className={`shrink-0 text-xs ${unread ? "font-bold text-lime-deep" : "text-ink-soft"}`}>{shortStamp(new Date(thread.at).toISOString())}</span>}
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className={`flex min-w-0 items-center gap-1.5 text-sm ${unread ? "font-semibold text-ink" : "text-ink-soft"}`}>
              {thread.previewTag && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${thread.previewTag.urgent ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-line text-ink-soft"}`}>{thread.previewTag.text}</span>}
              <span className="truncate">{thread.preview}</span>
            </span>
            {unread && (
              <span className="shrink-0 rounded-full bg-lime px-2 text-xs font-bold leading-5 text-ink" aria-label={`${thread.unread} non lu${thread.unread > 1 ? "s" : ""}`}>
                {thread.unread}
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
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
}: {
  plan: "free" | "pro" | "entreprise";
  query?: string; // recherche de la barre du haut : filtre les fils (nom, aperçu, titres des notifications)
  sourceById: Map<string, SourceProfile>;
  sourceNews: number; // nouveaux AO dans les sources suivies (pastille historique de la cloche)
  onOpenSources: () => void;
  onBack: () => void;
  onUnread: (count: number) => void;
  openId?: string | null; // notification à ouvrir d'office (clic sur la notification de l'appareil)
  onOpened?: () => void;
}) {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState(false);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [threadKey, setThreadKey] = useState<string | null>(null);
  const [tenders, setTenders] = useState<TenderCard[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const navigate = useNavigate();
  const [chats, setChats] = useState<{ hasTeam: boolean; team: ChatTeam; conversations: ConversationInfo[] } | null>(null);

  // `silent` : relecture automatique, une erreur réseau passagère n'affiche pas de message si la liste est déjà là.
  const refresh = useCallback(async (silent = false) => {
    try {
      const data = await fetchInbox();
      setItems(data.items);
      onUnread(data.unread);
      setError(false);
    } catch {
      if (!silent) setError(true);
    }
  }, [onUnread]);

  // Discussions d'équipe : le salon et un privé par coéquipier, comme dans la page « Messages ».
  const loadChats = useCallback(async () => {
    try {
      setChats(await fetchConversations());
    } catch {
      // sans équipe ou hors ligne : la liste ne montre que les notifications
    }
  }, []);

  useEffect(() => {
    void refresh();
    void loadChats();
  }, [refresh, loadChats]);

  // Rafraîchissement automatique (20/10/2026) : toutes les 30 s tant que la page est visible, et dès qu'on revient sur l'onglet.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      void refresh(true);
      void loadChats();
    };
    const timer = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [refresh, loadChats]);

  const threads = useMemo(() => buildThreads(items ?? [], chats), [items, chats]);
  const thread = threadKey ? (threads.find((t) => t.key === threadKey && t.kind !== "chat") ?? null) : null;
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
    if (!opened || opened.type === "announcement" || opened.type === "team") {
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
    setThreadKey(threadKeyOfItem(item)); // « retour » ramène au fil de cette notification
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

  // « Tout marquer comme lu » dans un fil : une requête par notification non lue (le serveur n'a pas de lecture par fil).
  async function readThread(t: Thread) {
    const pending = t.items.filter((i) => !i.read);
    const ids = new Set(pending.map((i) => i.id));
    setItems((all) => all?.map((i) => (ids.has(i.id) ? { ...i, read: true } : i)) ?? null);
    await Promise.all(pending.map((i) => markInboxRead(i)));
    void refresh();
  }

  const unread = items?.filter((i) => !i.read).length ?? 0;
  const chatUnread = chats?.hasTeam ? chats.conversations.reduce((sum, c) => sum + c.unread, 0) : 0;
  const teamEventsUnread = threads.find((t) => t.kind === "team")?.unread ?? 0;

  // ---- Détail d'une notification ----
  if (opened) {
    return (
      <div>
        <button type="button" onClick={() => setOpenedId(null)} className="mb-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded px-2 text-sm font-semibold text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {thread ? thread.name : "Notifications"}
        </button>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs font-semibold text-ink-soft">{relative(opened.createdAt)}</p>
          <h2 className="mt-1 font-head text-xl font-bold text-ink">{opened.title}</h2>
          {opened.body && <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{opened.body}</p>}
          {(opened.type === "announcement" || opened.type === "team") && opened.link && (
            <a href={opened.link} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-lime px-4 text-sm font-bold text-darker hover:opacity-90">
              {opened.type === "team" ? "Ouvrir mon équipe" : "Voir"}
            </a>
          )}
        </div>
        {opened.type !== "announcement" && opened.type !== "team" && (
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

  // ---- Contenu d'un fil (source suivie, rapports, rappels, événements d'équipe, annonces) ----
  if (thread) {
    const days: Array<{ label: string; items: InboxItem[] }> = [];
    for (const item of thread.items) {
      const label = dayGroup(item.createdAt);
      const last = days[days.length - 1];
      if (last && last.label === label) last.items.push(item);
      else days.push({ label, items: [item] });
    }
    return (
      <div>
        <button type="button" onClick={() => setThreadKey(null)} className="mb-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded px-2 text-sm font-semibold text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Notifications
        </button>
        <div className="flex items-center gap-3">
          <ThreadAvatar thread={thread} team={chats?.team ?? null} />
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-1.5 font-head text-xl font-bold text-ink">
              <span className="truncate">{thread.name}</span>
              {thread.kind === "announcement" && <VerifiedBadge className="h-5 w-5 shrink-0" />}
            </h1>
            <p className="text-xs text-ink-soft">
              {thread.items.length} notification{thread.items.length > 1 ? "s" : ""}
              {thread.unread > 0 ? ` · ${thread.unread} non lue${thread.unread > 1 ? "s" : ""}` : ""}
            </p>
          </div>
          {thread.unread > 0 && (
            <button type="button" onClick={() => void readThread(thread)} className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-3 text-sm font-semibold text-ink-soft hover:bg-white hover:text-ink">
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Tout marquer comme lu</span>
              <span className="sm:hidden">Tout lire</span>
            </button>
          )}
        </div>
        {days.map((day) => (
          <section key={day.label} className="mt-4">
            <h2 className="px-1 text-xs font-bold uppercase tracking-wide text-ink-soft">{day.label}</h2>
            <ul className="mt-2 space-y-2">
              {day.items.map((item) => {
                const tag = item.type === "reminder" ? deadlineTag(item.meta?.deadline) : null;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => void open(item)}
                      className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-left hover:border-lime ${item.read ? "border-line bg-white" : "border-lime/50 bg-[#f6faf0] dark:bg-lime/10"}`}
                    >
                      <span className="min-w-0 flex-1">
                        {tag && <span className={`mb-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${tag.urgent ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-line text-ink-soft"}`}>{tag.text}</span>}
                        <span className={`block text-[15px] text-ink ${item.read ? "font-semibold" : "font-bold"}`}>{thread.kind === "follow" ? item.body || item.title : item.title}</span>
                        {thread.kind !== "follow" && item.body && <span className="mt-0.5 line-clamp-2 block text-sm text-ink-soft">{item.body}</span>}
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
      </div>
    );
  }

  // ---- Liste des fils ----
  const needle = norm(query.trim());
  const searching = needle.length >= 2;
  const rows = threads
    .filter((t) => threadMatches(filter, t))
    .filter((t) => !searching || norm(`${t.name} ${t.preview} ${t.items.map((i) => `${i.title} ${i.body ?? ""}`).join(" ")}`).includes(needle));
  // Forfait Free : les alertes et le rapport du jour sont réservés à Pro (20/10/2026), on le dit au lieu d'afficher un vide.
  const locked = plan === "free" && (filter === "alert" || filter === "report") && rows.length === 0 && !searching;
  const nothingAtAll = items?.length === 0 && !chats?.hasTeam;

  function openThread(t: Thread) {
    if (t.kind === "chat" && t.chat) navigate(routeOf(t.chat));
    else setThreadKey(t.key);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onBack} aria-label="Retour" className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-white lg:hidden">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h1 className="font-head text-2xl font-bold text-ink">Notifications</h1>
        </div>
        <div className="flex items-center gap-1">
          {unread > 0 && (
            <button type="button" onClick={() => void readAll()} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-3 text-sm font-semibold text-ink-soft hover:bg-white hover:text-ink">
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Tout marquer comme lu</span>
              <span className="sm:hidden">Tout lire</span>
            </button>
          )}
          <a href="/app/alertes" aria-label="Réglages des notifications" title="Réglages des notifications" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-soft hover:bg-white hover:text-ink">
            <Settings className="h-5 w-5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {items && (
        <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrer les notifications">
          {FILTERS.map((f) => {
            // « Non lus » compte les notifications et les messages non lus ; « Équipe » les messages et les événements d'équipe non lus.
            const count = f.key === "unread" ? unread + chatUnread : f.key === "team" ? chatUnread + teamEventsUnread : 0;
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

      <PushPrompt />

      {sourceNews > 0 && (
        <button type="button" onClick={onOpenSources} className="mt-3 flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-4 text-left hover:border-lime">
          <Bell className="h-5 w-5 shrink-0 text-lime" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-semibold text-ink">{sourceNews} nouveau{sourceNews > 1 ? "x" : ""} dans les sources que tu suis</span>
          <ChevronRight className="h-4 w-4 text-ink-soft" aria-hidden="true" />
        </button>
      )}

      {items && rows.length > 0 && (
        <ul className={`${CARD} mt-4 divide-y divide-line overflow-hidden`}>
          {rows.map((t) => (
            <ThreadRow key={t.key} thread={t} team={chats?.team ?? null} onOpen={() => openThread(t)} />
          ))}
        </ul>
      )}

      {locked && (
        <div className="mt-4 rounded-xl border border-dashed border-line bg-white p-6 text-center">
          <Lock className="mx-auto h-6 w-6 text-lime" aria-hidden="true" />
          <p className="mt-2 font-head text-lg font-bold text-ink">Réservé aux forfaits Pro et Entreprise</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-soft">
            {filter === "report"
              ? "Avec Pro, tu reçois chaque jour un rapport des appels d'offres qui correspondent à tes secteurs et à tes régions."
              : "Avec Pro, tu es prévenu quand un de tes favoris arrive à échéance et quand une source que tu suis publie un nouvel appel d'offres."}
          </p>
          <a href="/abonnement?plan=pro" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-lime px-4 text-sm font-bold text-darker hover:opacity-90">Voir le forfait Pro</a>
        </div>
      )}

      {items && rows.length === 0 && !locked && !nothingAtAll && (
        <p className="mt-4 rounded-xl border border-dashed border-line bg-white p-6 text-center text-sm text-ink-soft">
          {filter === "unread" ? "Tout est lu." : searching ? "Aucun résultat pour cette recherche." : "Aucune notification dans cette catégorie."}
        </p>
      )}

      {items === null && !error && (
        <div className="flex justify-center py-10">
          <LoaderCircle className="h-7 w-7 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )}
      {error && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950 dark:text-red-300">Impossible de charger les notifications. <button type="button" onClick={() => void refresh()} className="cursor-pointer font-semibold underline">Réessayer</button></p>}
      {nothingAtAll && filter === "all" && (
        <div className="mt-4 rounded-xl border border-dashed border-line bg-white p-8 text-center">
          <p className="font-head text-lg font-bold text-ink">Rien pour le moment</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-soft">
            {plan === "free"
              ? "Les nouveautés d'AOMakity apparaîtront ici. Avec le forfait Pro, tu reçois aussi chaque jour un rapport des appels d'offres qui te correspondent."
              : "Ton rapport du jour apparaîtra ici quand de nouveaux appels d'offres correspondent à tes secteurs et régions (à régler dans Mes alertes)."}
          </p>
          {plan === "free" ? (
            <a href="/abonnement?plan=pro" className="mt-4 inline-flex min-h-11 items-center px-4 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime">Voir Pro</a>
          ) : (
            <a href="/alertes" className="mt-4 inline-flex min-h-11 items-center px-4 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime">Mes alertes</a>
          )}
        </div>
      )}
    </div>
  );
}
