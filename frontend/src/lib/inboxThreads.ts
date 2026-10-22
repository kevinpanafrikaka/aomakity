import type { ChatTeam, ConversationInfo, InboxItem } from "./api";
import { daysUntil } from "./dates";

// Page « Notifications » façon WhatsApp (20/10/2026) : une ligne par « fil » plutôt qu'une ligne par notification.
// Un fil = une discussion d'équipe (salon ou privé), OU toutes les notifications d'une même source/d'un même émetteur suivi,
// OU tous les rapports du jour, OU tous les rappels de favoris, OU les événements de l'équipe, OU les annonces d'AOMakity.
// Fonctions pures (aucun accès réseau) pour pouvoir les tester seules.

export type InboxAvatar = NonNullable<NonNullable<InboxItem["meta"]>["avatar"]>;

export type ThreadKind = "chat" | "follow" | "report" | "reminder" | "team" | "announcement";

export interface Thread {
  key: string;
  kind: ThreadKind;
  name: string;
  preview: string;
  previewTag: { text: string; urgent: boolean } | null; // étiquette d'urgence d'un rappel (« Demain »), affichée devant l'aperçu
  at: number | null; // dernière activité (ms) ; null = discussion encore vide
  unread: number;
  avatar: InboxAvatar | null;
  chat: ConversationInfo | null;
  items: InboxItem[]; // du plus récent au plus ancien (vide pour une discussion)
}

// « 2026-10-20 14:03:11 » (UTC, comme renvoyé par l'API) → millisecondes ; NaN si illisible.
export function itemTime(createdAt: string): number {
  return Date.parse(createdAt.replace(" ", "T") + "Z");
}

// Étiquette d'urgence d'un rappel, calculée à l'affichage à partir de la date limite (elle reste juste d'un jour à l'autre).
export function deadlineTag(deadline?: string): { text: string; urgent: boolean } | null {
  const days = daysUntil(deadline ?? null);
  if (days === null) return null;
  if (days < 0) return { text: "Clôturé", urgent: false };
  if (days === 0) return { text: "Aujourd'hui", urgent: true };
  if (days === 1) return { text: "Demain", urgent: true };
  return { text: `Dans ${days} jours`, urgent: days <= 3 };
}

// « JAO Guinée a publié un nouvel appel d'offres » → « JAO Guinée » ; « X a lancé … » de même.
function followName(item: InboxItem): string {
  const fromAvatar = item.meta?.avatar?.name?.trim();
  if (fromAvatar) return fromAvatar;
  return item.title.replace(/\s+a (publié|lancé)\s.*$/i, "").trim() || item.title;
}

// Fil auquel appartient une notification (sert aussi à ouvrir le bon fil quand on arrive depuis la notification de l'appareil).
export function threadKeyOfItem(item: InboxItem): string {
  switch (item.type) {
    case "follow":
      return `follow:${followName(item).toLowerCase()}`;
    case "report":
      return "report";
    case "reminder":
      return "reminder";
    case "team":
      return "team-events";
    default:
      return "announcement";
  }
}

export function chatPreviewOf(c: ConversationInfo): string {
  const last = c.last;
  if (!last) return "Aucun message pour l'instant";
  if (last.deleted) return "Message supprimé";
  return `${last.mine ? "Toi" : last.senderName.split(" ")[0]} : ${last.text ?? (last.hasTender ? "appel d'offres joint" : "")}`;
}

const clip = (text: string) => text.replace(/\s+/g, " ").trim();

function fromItems(key: string, kind: ThreadKind, name: string, items: InboxItem[]): Thread {
  const latest = items[0]!;
  let preview = clip(latest.body || latest.title);
  let previewTag: Thread["previewTag"] = null;
  if (kind === "report") preview = clip(latest.body ? `${latest.title} · ${latest.body}` : latest.title);
  else if (kind === "announcement" || kind === "team") preview = clip(latest.title);
  else if (kind === "reminder") {
    previewTag = deadlineTag(latest.meta?.deadline);
    // le texte d'un rappel finit par « · date limite : … » : l'étiquette d'urgence la remplace
    preview = clip((latest.body || latest.title).replace(/\s*·\s*date limite\s*:.*$/i, ""));
  }
  const time = itemTime(latest.createdAt);
  return {
    key,
    kind,
    name,
    preview,
    previewTag,
    at: Number.isNaN(time) ? null : time,
    unread: items.filter((i) => !i.read).length,
    avatar: kind === "follow" ? (latest.meta?.avatar ?? null) : null,
    chat: null,
    items,
  };
}

const NAMES: Record<Exclude<ThreadKind, "chat" | "follow">, string> = {
  report: "Rapport du jour",
  reminder: "Rappels de mes favoris",
  team: "Événements de l'équipe",
  announcement: "AOMakity",
};

// Tous les fils, du plus récemment actif au moins récent (les discussions encore vides à la fin).
export function buildThreads(items: InboxItem[], chats: { hasTeam: boolean; team: ChatTeam; conversations: ConversationInfo[] } | null): Thread[] {
  const groups = new Map<string, InboxItem[]>();
  for (const item of [...items].sort((a, b) => itemTime(b.createdAt) - itemTime(a.createdAt))) {
    const key = threadKeyOfItem(item);
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  const threads: Thread[] = [];
  for (const [key, list] of groups) {
    const first = list[0]!;
    const kind: ThreadKind = first.type === "follow" ? "follow" : first.type === "report" ? "report" : first.type === "reminder" ? "reminder" : first.type === "team" ? "team" : "announcement";
    threads.push(fromItems(key, kind, kind === "follow" ? followName(first) : NAMES[kind as keyof typeof NAMES], list));
  }
  if (chats?.hasTeam) {
    for (const c of chats.conversations) {
      const time = c.last ? Date.parse(c.last.at) : NaN;
      threads.push({
        key: c.kind === "team" ? "chat:salon" : `chat:${c.withUser?.userId ?? ""}`,
        kind: "chat",
        name: c.kind === "team" ? chats.team.name || "Salon de l'équipe" : (c.withUser?.name ?? "Membre"),
        preview: chatPreviewOf(c),
        previewTag: null,
        at: Number.isNaN(time) ? null : time,
        unread: c.unread,
        avatar: null,
        chat: c,
        items: [],
      });
    }
  }
  return threads.sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity) || a.name.localeCompare(b.name, "fr"));
}

// Quels fils montre chaque bouton.
export type Filter = "all" | "unread" | "alert" | "report" | "team";
export function threadMatches(filter: Filter, t: Thread): boolean {
  switch (filter) {
    case "all":
      return true;
    case "unread":
      return t.unread > 0;
    case "alert":
      return t.kind === "follow" || t.kind === "reminder";
    case "report":
      return t.kind === "report";
    case "team":
      return t.kind === "chat" || t.kind === "team";
  }
}
