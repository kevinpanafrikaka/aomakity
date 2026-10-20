import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Bell, CalendarClock, CheckCheck, ChevronDown, ChevronRight, LoaderCircle, Lock, Megaphone, Rss, Bookmark, Settings, Users } from "lucide-react";
import { SourceAvatar } from "../SourceBadge";
import TenderItem from "../TenderItem";
import { PushPrompt } from "./PushSettings";
import ConversationList, { routeOf } from "../ConversationList";
import { alsoSourceProfiles, fetchConversations, fetchInbox, fetchTenders, markInboxRead, type ChatTeam, type ConversationInfo, type InboxItem, type SourceProfile, type TenderCard } from "../../lib/api";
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

// Cinq boutons fixes (20/10/2026, demande de Kevin), toujours visibles : « Alertes » = rappels d'échéance de favoris + nouveaux AO des
// sources et émetteurs suivis ; « Rapports » = rapport du jour ; « Équipe » = arrivées, départs, forfait + discussions. Les annonces
// d'AOMakity (et tout futur type de notification) n'ont pas de bouton : on les voit sous « Toutes » et « Non lus ».
type Filter = "all" | "unread" | "alert" | "report" | "team";

const FILTERS: Array<{ key: Filter; label: string; test: (item: InboxItem) => boolean }> = [
  { key: "all", label: "Toutes", test: () => true },
  { key: "unread", label: "Non lus", test: (item) => !item.read },
  { key: "alert", label: "Alertes", test: (item) => item.type === "reminder" || item.type === "follow" },
  { key: "report", label: "Rapports", test: (item) => item.type === "report" },
  { key: "team", label: "Équipe", test: (item) => item.type === "team" },
];

// Nom d'une discussion pour la recherche du haut : le salon porte le nom de l'entreprise, un privé celui du coéquipier.
function titleOfConversation(c: ConversationInfo, team: ChatTeam): string {
  return c.kind === "team" ? team.name || "Salon de l'équipe" : (c.withUser?.name ?? "Membre");
}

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
}) {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState(false);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [tenders, setTenders] = useState<TenderCard[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const navigate = useNavigate();
  const [chats, setChats] = useState<{ hasTeam: boolean; team: ChatTeam; conversations: ConversationInfo[] } | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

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

  // Discussions d'équipe (bouton « Équipe ») : le salon et un privé par coéquipier, comme dans la page « Messages ».
  const loadChats = useCallback(async () => {
    try {
      setChats(await fetchConversations());
    } catch {
      // sans équipe ou hors ligne : le bouton « Équipe » montre seulement les événements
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
  const chatUnread = chats?.hasTeam ? chats.conversations.reduce((sum, c) => sum + c.unread, 0) : 0;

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
            // « Non lus » compte les notifications et les messages non lus ; « Équipe » compte les messages non lus des discussions.
            const count = f.key === "unread" ? items.filter(f.test).length + chatUnread : f.key === "team" ? chatUnread : 0;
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

      {(() => {
        const active = FILTERS.find((f) => f.key === filter) ?? FILTERS[0]!;
        const needle = query.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
        const norm = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
        const shown = (items ?? []).filter(active.test).filter((i) => needle.length < 2 || norm(`${i.title} ${i.body ?? ""}`).includes(needle));
        // Discussions d'équipe : seulement dans le bouton « Équipe », filtrées par la recherche du haut.
        // Les discussions apparaissent sous « Toutes » (toutes), « Non lus » (celles qui ont des messages non lus) et « Équipe » (toutes).
        const showChats = (filter === "all" || filter === "unread" || filter === "team") && !!chats?.hasTeam;
        const chatList = showChats
          ? chats!.conversations.filter((c) => (filter !== "unread" || c.unread > 0) && (needle.length < 2 || norm(titleOfConversation(c, chats!.team)).includes(needle)))
          : [];
        // Regroupement (20/10/2026) : plusieurs « nouveaux AO » de la même source ou du même émetteur, le même jour, forment une seule ligne qui se déplie.
        type Entry = { kind: "item"; item: InboxItem } | { kind: "group"; key: string; items: InboxItem[] };
        const groups: Array<{ label: string; entries: Entry[] }> = [];
        for (const item of shown) {
          const label = dayGroup(item.createdAt);
          let day = groups[groups.length - 1];
          if (!day || day.label !== label) {
            day = { label, entries: [] };
            groups.push(day);
          }
          if (item.type === "follow") {
            const key = `${label}|${item.title}`;
            const existing = day.entries.find((e): e is Extract<Entry, { kind: "group" }> => e.kind === "group" && e.key === key);
            if (existing) {
              existing.items.push(item);
              continue;
            }
            const single = day.entries.findIndex((e) => e.kind === "item" && e.item.type === "follow" && e.item.title === item.title);
            if (single >= 0) {
              const first = (day.entries[single] as Extract<Entry, { kind: "item" }>).item;
              day.entries[single] = { kind: "group", key, items: [first, item] };
              continue;
            }
          }
          day.entries.push({ kind: "item", item });
        }
        const renderItem = (item: InboxItem, nested = false) => {
          const tag = item.type === "reminder" ? deadlineTag(item.meta?.deadline) : null;
          const avatar = item.type === "follow" ? item.meta?.avatar : null;
          return (
            <li key={`${item.type}-${item.id}`}>
              <button
                type="button"
                onClick={() => void open(item)}
                className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-left hover:border-lime ${item.read ? "border-line bg-white" : "border-lime/50 bg-[#f6faf0] dark:bg-lime/10"}`}
              >
                {nested ? null : avatar ? (
                  <span className="mt-0.5 shrink-0">
                    <SourceAvatar source={avatar} size={40} />
                  </span>
                ) : (
                  <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-lime">
                    {item.type === "report" ? <CalendarClock className="h-5 w-5" aria-hidden="true" /> : item.type === "follow" ? <Rss className="h-5 w-5" aria-hidden="true" /> : item.type === "reminder" ? <Bookmark className="h-5 w-5" aria-hidden="true" /> : item.type === "team" ? <Users className="h-5 w-5" aria-hidden="true" /> : <Megaphone className="h-5 w-5" aria-hidden="true" />}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {!nested && <span className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">{item.type === "report" ? "Rapport du jour" : item.type === "follow" ? "Suivi" : item.type === "reminder" ? "Rappel" : item.type === "team" ? "Équipe" : "AOMakity"}</span>}
                    {tag && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${tag.urgent ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-line text-ink-soft"}`}>{tag.text}</span>}
                  </span>
                  <span className={`block text-[15px] text-ink ${item.read ? "font-semibold" : "font-bold"}`}>{nested ? (item.body || item.title) : item.title}</span>
                  {!nested && item.body && <span className="mt-0.5 line-clamp-2 block text-sm text-ink-soft">{item.body}</span>}
                  <span className="mt-1 block text-xs text-ink-soft">{relative(item.createdAt)}</span>
                </span>
                {!item.read && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-lime" aria-label="Non lue" />}
              </button>
            </li>
          );
        };
        const renderGroup = (entry: Extract<Entry, { kind: "group" }>) => {
          const first = entry.items[0]!;
          const isOpen = expanded.has(entry.key);
          const unreadInGroup = entry.items.filter((i) => !i.read).length;
          const count = entry.items.length;
          // « X a publié un nouvel appel d'offres » → « X a publié 3 nouveaux appels d'offres ».
          const title = /un nouvel appel d'offres/.test(first.title) ? first.title.replace("un nouvel appel d'offres", `${count} nouveaux appels d'offres`) : `${first.title} (${count})`;
          const avatar = first.meta?.avatar;
          return (
            <li key={entry.key}>
              <button
                type="button"
                onClick={() => setExpanded((set) => { const next = new Set(set); if (next.has(entry.key)) next.delete(entry.key); else next.add(entry.key); return next; })}
                aria-expanded={isOpen}
                className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-left hover:border-lime ${unreadInGroup === 0 ? "border-line bg-white" : "border-lime/50 bg-[#f6faf0] dark:bg-lime/10"}`}
              >
                {avatar ? (
                  <span className="mt-0.5 shrink-0"><SourceAvatar source={avatar} size={40} /></span>
                ) : (
                  <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-lime"><Rss className="h-5 w-5" aria-hidden="true" /></span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Suivi</span>
                  <span className={`block text-[15px] text-ink ${unreadInGroup === 0 ? "font-semibold" : "font-bold"}`}>{title}</span>
                  <span className="mt-1 block text-xs text-ink-soft">
                    {unreadInGroup > 0 ? `${unreadInGroup} non lu${unreadInGroup > 1 ? "s" : ""} · ` : ""}
                    {relative(first.createdAt)}
                  </span>
                </span>
                {isOpen ? <ChevronDown className="mt-2 h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" /> : <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" />}
              </button>
              {isOpen && <ul className="mt-2 space-y-2 border-l-2 border-line pl-3">{entry.items.map((item) => renderItem(item, true))}</ul>}
            </li>
          );
        };
        // Forfait Free : les alertes et le rapport du jour sont réservés à Pro (20/10/2026), on le dit au lieu d'afficher un vide.
        const locked = plan === "free" && (filter === "alert" || filter === "report") && shown.length === 0 && needle.length < 2;
        return (
          <>
            {showChats && (filter === "team" || chatList.length > 0) && (
              <section className="mt-4">
                <h2 className="px-1 text-xs font-bold uppercase tracking-wide text-ink-soft">Discussions</h2>
                <div className="mt-2">
                  {chatList.length > 0 ? <ConversationList conversations={chatList} team={chats!.team} onOpen={(c) => navigate(routeOf(c))} /> : <p className="rounded-xl border border-dashed border-line bg-white p-5 text-center text-sm text-ink-soft">Aucune discussion ne correspond.</p>}
                </div>
                {filter === "team" && shown.length > 0 && <h2 className="mt-6 px-1 text-xs font-bold uppercase tracking-wide text-ink-soft">Événements de l'équipe</h2>}
              </section>
            )}
            {groups.map((group) => (
              <section key={group.label} className="mt-4">
                <h2 className="px-1 text-xs font-bold uppercase tracking-wide text-ink-soft">{group.label}</h2>
                <ul className="mt-2 space-y-2">{group.entries.map((entry) => (entry.kind === "group" ? renderGroup(entry) : renderItem(entry.item)))}</ul>
              </section>
            ))}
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
            {items && shown.length === 0 && !locked && !(showChats && chatList.length > 0) && !(filter === "all" && items.length === 0) && (
              <p className="mt-4 rounded-xl border border-dashed border-line bg-white p-6 text-center text-sm text-ink-soft">
                {filter === "unread" ? "Tout est lu." : needle.length >= 2 ? "Aucun résultat pour cette recherche." : "Aucune notification dans cette catégorie."}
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
      {items?.length === 0 && filter === "all" && !chats?.hasTeam && (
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
