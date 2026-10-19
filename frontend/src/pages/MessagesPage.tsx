import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FileText, LoaderCircle, MessageSquare, Send, Users } from "lucide-react";
import { Frame } from "../lib/embedded";
import { daysUntil, shortDate } from "../lib/dates";
import {
  deleteChatMessage,
  fetchChatMessages,
  fetchConversations,
  fetchTenders,
  markChatRead,
  notifyMessagesChanged,
  sendChatMessage,
  type ChatMessage,
  type ChatTeam,
  type ConversationInfo,
  type TenderCard,
} from "../lib/api";

// Messagerie d'équipe (19/10/2026, décisions de Kevin) : le salon de l'équipe et des messages privés entre deux membres.
// L'administrateur ne lit pas les privés des autres. Pas de temps réel : la discussion ouverte se rafraîchit toute seule
// toutes les 5 s, la liste toutes les 15 s (seulement quand l'onglet est visible). Le serveur fait respecter qui lit quoi.
// Adresses : /app/messages (liste), /app/messages/salon, /app/messages/membre/<identifiant>.

const POLL_THREAD_MS = 5_000;
const POLL_LIST_MS = 15_000;
const MAX_LENGTH = 2000;

const card = "rounded-2xl border border-line bg-white shadow-[0_2px_24px_rgba(22,33,26,0.05)]";
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

// Heure du jour, « Hier », ou la date : pour la liste des conversations.
function shortStamp(iso: string): string {
  const diff = Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / 86_400_000);
  if (diff <= 0) return clock(iso);
  if (diff === 1) return "Hier";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

// Titre de séparation entre deux jours dans une discussion.
function dayTitle(iso: string): string {
  const diff = Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / 86_400_000);
  if (diff <= 0) return "Aujourd'hui";
  if (diff === 1) return "Hier";
  return new Date(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

function mergeMessages(previous: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(previous.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m); // un message revu remplace l'ancien (ex. devenu « supprimé »)
  return [...byId.values()].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id.localeCompare(b.id)));
}

function useVisiblePolling(callback: () => void, everyMs: number, active: boolean) {
  const saved = useRef(callback);
  saved.current = callback;
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      if (document.visibilityState === "visible") saved.current();
    };
    const timer = window.setInterval(tick, everyMs);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [everyMs, active]);
}

// Rond façon WhatsApp : photo si elle existe (ou logo du salon), sinon initiales ; le salon sans logo garde l'icône d'équipe.
function Avatar({ name, src, team = false, size = "h-12 w-12" }: { name: string; src?: string | null; team?: boolean; size?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  if (src && !broken) {
    return <img src={src} alt="" aria-hidden="true" onError={() => setBroken(true)} className={`${size} shrink-0 rounded-full border border-line bg-white object-cover`} />;
  }
  return (
    <span aria-hidden="true" className={`flex ${size} shrink-0 items-center justify-center rounded-full text-sm font-bold ${team ? "bg-darker text-lime" : "bg-lime/25 text-lime-deep"}`}>
      {team ? <Users className="h-5 w-5" /> : initials(name)}
    </span>
  );
}

// Le salon porte le nom de l'entreprise (une fois « Mon entreprise » enregistré), sinon « Salon de l'équipe ».
const titleOf = (c: ConversationInfo, team: ChatTeam) => (c.kind === "team" ? team.name || "Salon de l'équipe" : (c.withUser?.name ?? "Membre"));
const avatarOf = (c: ConversationInfo, team: ChatTeam) => (c.kind === "team" ? team.logoUrl : (c.withUser?.avatarUrl ?? null));
const routeOf = (c: ConversationInfo) => (c.kind === "team" ? "/app/messages/salon" : `/app/messages/membre/${c.withUser?.userId ?? ""}`);

// ---- Appel d'offres joint à un message ----
// Les cartes viennent de db-tenders (le message ne garde que l'identifiant) : une lecture par AO, mémorisée.
const tenderCache = new Map<string, Promise<TenderCard | null>>();
function loadTender(id: string): Promise<TenderCard | null> {
  let pending = tenderCache.get(id);
  if (!pending) {
    pending = fetchTenders(1, 1, undefined, undefined, { ids: [id], includeClosed: true })
      .then((r) => r.tenders[0] ?? null)
      .catch(() => {
        tenderCache.delete(id);
        return null;
      });
    tenderCache.set(id, pending);
  }
  return pending;
}

function AttachedTender({ id, mine }: { id: string; mine: boolean }) {
  const [tender, setTender] = useState<TenderCard | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    loadTender(id).then((t) => alive && setTender(t));
    return () => {
      alive = false;
    };
  }, [id]);

  const days = tender ? daysUntil(tender.deadline_at) : null;
  const deadline = days === null ? null : days < 0 ? "Clôturé" : days === 0 ? "Clôture aujourd'hui" : `Clôture dans ${days} j`;
  const frame = `mt-2 block rounded-xl border p-3 text-left ${mine ? "border-lime/50 bg-white/70" : "border-line bg-surface"}`;

  if (tender === undefined) return <div className={`${frame} text-sm text-ink-soft`}>Chargement de l'appel d'offres…</div>;
  if (tender === null) return <div className={`${frame} text-sm text-ink-soft`}>Appel d'offres indisponible.</div>;
  return (
    <a href={`/app?ao=${encodeURIComponent(id)}`} className={`${frame} hover:border-lime`}>
      <span className="flex items-start gap-2.5">
        <FileText className="mt-0.5 h-5 w-5 shrink-0 text-lime-deep" aria-hidden="true" />
        <span className="min-w-0">
          <span className="line-clamp-2 block text-sm font-semibold leading-snug text-ink">{tender.display_title || tender.title}</span>
          {tender.buyer && <span className="mt-0.5 block truncate text-xs text-ink-soft">{tender.buyer}</span>}
          {deadline && (
            <span className={`mt-1 block text-xs font-semibold ${days !== null && days >= 0 && days <= 3 ? "text-amber-800" : "text-ink-soft"}`}>
              {deadline}
              {tender.deadline_at ? ` · ${shortDate(tender.deadline_at)}` : ""}
            </span>
          )}
          <span className="mt-1.5 block text-xs font-bold text-lime-deep">Voir l'annonce</span>
        </span>
      </span>
    </a>
  );
}

// ---- Une bulle ----
function Bubble({ message, showName, selected, onSelect, onDelete }: { message: ChatMessage; showName: boolean; selected: boolean; onSelect: () => void; onDelete: () => Promise<void> }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const canDelete = message.mine && !message.deleted;
  useEffect(() => {
    if (!selected) setArmed(false);
  }, [selected]);

  return (
    <div className={`flex flex-col ${message.mine ? "items-end" : "items-start"}`}>
      <div
        role={canDelete ? "button" : undefined}
        tabIndex={canDelete ? 0 : undefined}
        aria-label={canDelete ? "Ton message : touche pour afficher les actions" : undefined}
        onClick={canDelete ? onSelect : undefined}
        onKeyDown={canDelete ? (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect()) : undefined}
        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${message.mine ? "rounded-br-md bg-lime/25" : "rounded-bl-md border border-line bg-white"} ${canDelete ? "cursor-pointer" : ""}`}
      >
        {showName && !message.mine && <p className="mb-0.5 text-xs font-bold text-lime-deep">{message.senderName}</p>}
        {message.deleted ? (
          <p className="text-sm italic text-ink-soft">Message supprimé</p>
        ) : (
          <>
            {message.body && <p className="whitespace-pre-wrap break-words text-[15px] leading-snug text-ink">{message.body}</p>}
            {message.tenderId && <AttachedTender id={message.tenderId} mine={message.mine} />}
          </>
        )}
        <p className="mt-1 text-right text-[11px] text-ink-soft">{clock(message.createdAt)}</p>
      </div>
      {canDelete && selected && (
        <div className="mt-1 flex items-center gap-1">
          {!armed ? (
            <button type="button" onClick={() => setArmed(true)} className="inline-flex min-h-9 cursor-pointer items-center rounded-md px-2.5 text-xs font-semibold text-ink-soft hover:bg-line hover:text-ink">
              Supprimer
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await onDelete();
                  setBusy(false);
                }}
                className="inline-flex min-h-9 cursor-pointer items-center rounded-md bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-label="Chargement" /> : "Oui, supprimer"}
              </button>
              <button type="button" onClick={() => setArmed(false)} className="inline-flex min-h-9 cursor-pointer items-center rounded-md px-2.5 text-xs font-semibold text-ink-soft hover:bg-line">
                Annuler
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---- Une discussion ----
function Thread({ info, team: teamInfo, onBack, onSent }: { info: ConversationInfo; team: ChatTeam; onBack: () => void; onSent: () => void }) {
  const [conversationId, setConversationId] = useState<string | null>(info.id);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(info.id !== null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);
  const lastMarked = useRef("");

  // Lecture des derniers messages : au chargement puis toutes les 5 s. Les nouveaux messages des autres sont marqués lus.
  const refresh = useCallback(
    async (id: string) => {
      try {
        const { messages: latest, hasMore: more } = await fetchChatMessages(id, { limit: 50 });
        setMessages((previous) => {
          if (previous.length === 0) setHasMore(more);
          return mergeMessages(previous, latest);
        });
        const lastIncoming = [...latest].reverse().find((m) => !m.mine && !m.deleted)?.createdAt ?? "";
        if (lastIncoming > lastMarked.current) {
          lastMarked.current = lastIncoming;
          markChatRead(id)
            .then(notifyMessagesChanged)
            .catch(() => undefined);
        }
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Impossible de charger la discussion");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (conversationId) void refresh(conversationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useVisiblePolling(() => conversationId && void refresh(conversationId), POLL_THREAD_MS, conversationId !== null);

  // Reste en bas quand on y est déjà (ou après un envoi) ; sinon on ne bouscule pas quelqu'un qui relit plus haut.
  useEffect(() => {
    const onScroll = () => {
      stickToBottom.current = document.documentElement.scrollHeight - window.scrollY - window.innerHeight < 240;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useLayoutEffect(() => {
    const down = () => stickToBottom.current && bottomRef.current?.scrollIntoView({ block: "end" });
    down();
    // Les cartes d'appel d'offres se chargent après coup et allongent la page : on redescend une fois qu'elles sont là.
    const later = window.setTimeout(down, 400);
    return () => window.clearTimeout(later);
  }, [messages]);

  async function loadOlder() {
    if (!conversationId || messages.length === 0) return;
    try {
      const { messages: older, hasMore: more } = await fetchChatMessages(conversationId, { before: messages[0]!.createdAt, limit: 50 });
      stickToBottom.current = false;
      setMessages((previous) => mergeMessages(previous, older));
      setHasMore(more);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger les messages plus anciens");
    }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      const sent = await sendChatMessage(
        conversationId ? { conversationId, body: text } : info.kind === "team" ? { team: true, body: text } : { withUserId: info.withUser!.userId, body: text }
      );
      stickToBottom.current = true;
      setConversationId(sent.conversationId);
      setMessages((previous) => mergeMessages(previous, [sent.message]));
      setDraft("");
      if (areaRef.current) areaRef.current.style.height = "auto";
      onSent();
      notifyMessagesChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible. Réessaie.");
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Ordinateur : Entrée envoie, Maj+Entrée va à la ligne. Téléphone : Entrée va à la ligne, le bouton envoie.
    if (event.key === "Enter" && !event.shiftKey && !window.matchMedia("(pointer: coarse)").matches) {
      event.preventDefault();
      void submit();
    }
  }

  const team = info.kind === "team";
  let previousDay = "";

  return (
    <div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Retour aux conversations" className="-ml-2 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-line hover:text-ink">
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <Avatar name={titleOf(info, teamInfo)} src={avatarOf(info, teamInfo)} team={team} size="h-11 w-11" />
        <div className="min-w-0">
          <h1 className="truncate font-head text-xl font-bold leading-tight text-ink">{titleOf(info, teamInfo)}</h1>
          <p className="text-xs text-ink-soft">{team ? "Visible par toute l'équipe" : "Message privé : visible seulement par vous deux"}</p>
        </div>
      </div>

      <div className="mt-5 space-y-2" aria-live="polite">
        {loading && (
          <div className="flex justify-center py-16">
            <LoaderCircle className="h-7 w-7 animate-spin text-lime" aria-label="Chargement" />
          </div>
        )}
        {!loading && hasMore && (
          <div className="flex justify-center pb-2">
            <button type="button" onClick={() => void loadOlder()} className="inline-flex min-h-11 cursor-pointer items-center rounded-md px-4 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
              Messages plus anciens
            </button>
          </div>
        )}
        {!loading && messages.length === 0 && (
          <p className="py-14 text-center text-sm text-ink-soft">
            {team ? "Personne n'a encore écrit dans le salon." : `Aucun message avec ${info.withUser?.name ?? "cette personne"}.`} Écris le premier.
          </p>
        )}
        {messages.map((m, i) => {
          const day = dayTitle(m.createdAt);
          const header = day !== previousDay;
          previousDay = day;
          const sameSender = !header && messages[i - 1]?.senderId === m.senderId;
          return (
            <div key={m.id} className={sameSender ? "" : "pt-2"}>
              {header && <p className="py-2 text-center text-xs font-semibold capitalize text-ink-soft">{day}</p>}
              <div className={team && !m.mine ? "flex items-end gap-2" : ""}>
              {team && !m.mine && (
                <div className="w-8 shrink-0 self-start">{!sameSender && <Avatar name={m.senderName} src={m.senderAvatarUrl} size="h-8 w-8" />}</div>
              )}
              <div className="min-w-0 flex-1">
              <Bubble
                message={m}
                showName={team && !sameSender}
                selected={selectedId === m.id}
                onSelect={() => setSelectedId((current) => (current === m.id ? null : m.id))}
                onDelete={async () => {
                  try {
                    await deleteChatMessage(m.id);
                    if (conversationId) await refresh(conversationId);
                    setSelectedId(null);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Suppression impossible");
                  }
                }}
              />
              </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} className="scroll-mb-44 lg:scroll-mb-28" />
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <form onSubmit={submit} className={`${card} sticky bottom-20 z-20 mt-4 flex items-end gap-2 p-2 lg:bottom-4`}>
        <label htmlFor="chat-draft" className="sr-only">
          Ton message
        </label>
        <textarea
          id="chat-draft"
          ref={areaRef}
          rows={1}
          maxLength={MAX_LENGTH}
          value={draft}
          placeholder="Écris un message…"
          onChange={(e) => {
            setDraft(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
          }}
          onKeyDown={onKeyDown}
          className="max-h-40 min-h-11 flex-1 resize-none rounded-xl bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-ink-soft/60 focus:outline-none focus:ring-2 focus:ring-lime/40"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          aria-label="Envoyer"
          className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-lime text-ink hover:bg-[#9ccc65] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sending ? <LoaderCircle className="h-5 w-5 animate-spin" aria-label="Envoi" /> : <Send className="h-5 w-5" aria-hidden="true" />}
        </button>
      </form>
      {draft.length > MAX_LENGTH - 200 && <p className="mt-1 text-right text-xs text-ink-soft">{draft.length}/{MAX_LENGTH}</p>}
    </div>
  );
}

// ---- Liste des conversations ----
function ConversationList({ conversations, team, onOpen }: { conversations: ConversationInfo[]; team: ChatTeam; onOpen: (c: ConversationInfo) => void }) {
  return (
    <ul className={`${card} divide-y divide-line overflow-hidden`}>
      {conversations.map((c) => {
        const last = c.last;
        const preview = !last
          ? "Aucun message pour l'instant"
          : last.deleted
            ? "Message supprimé"
            : `${last.mine ? "Toi" : last.senderName.split(" ")[0]} : ${last.text ?? (last.hasTender ? "appel d'offres joint" : "")}`;
        return (
          <li key={c.kind === "team" ? "team" : c.withUser?.userId}>
            <button type="button" onClick={() => onOpen(c)} className="flex min-h-[72px] w-full cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-surface">
              <Avatar name={titleOf(c, team)} src={avatarOf(c, team)} team={c.kind === "team"} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`truncate text-[15px] text-ink ${c.unread > 0 ? "font-bold" : "font-semibold"}`}>{titleOf(c, team)}</span>
                  {last && <span className={`shrink-0 text-xs ${c.unread > 0 ? "font-bold text-lime-deep" : "text-ink-soft"}`}>{shortStamp(last.at)}</span>}
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span className={`truncate text-sm ${c.unread > 0 ? "font-semibold text-ink" : "text-ink-soft"}`}>{preview}</span>
                  {c.unread > 0 && (
                    <span className="shrink-0 rounded-full bg-lime px-2 text-xs font-bold leading-5 text-ink" aria-label={`${c.unread} message${c.unread > 1 ? "s" : ""} non lu${c.unread > 1 ? "s" : ""}`}>
                      {c.unread}
                    </span>
                  )}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default function MessagesPage() {
  const navigate = useNavigate();
  const rest = (useParams()["*"] ?? "").replace(/\/+$/, "");
  const [data, setData] = useState<{ hasTeam: boolean; team: ChatTeam; conversations: ConversationInfo[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await fetchConversations());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger tes messages");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useVisiblePolling(() => void load(), POLL_LIST_MS, rest === "");

  const open = rest === "salon" ? "salon" : rest.startsWith("membre/") ? rest.slice("membre/".length) : null;
  const current = data && open ? data.conversations.find((c) => (open === "salon" ? c.kind === "team" : c.withUser?.userId === open)) : null;

  return (
    <Frame outerClass="min-h-screen bg-[#fafbf8]" header={<span />} mainClass="mx-auto max-w-3xl px-5 pb-24 pt-8 sm:pt-12">
      {error && !data && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {!data && !error && (
        <div className="flex justify-center py-20">
          <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )}

      {data && !data.hasTeam && (
        <div className="space-y-5">
          <h1 className="font-head text-3xl font-bold text-ink">Messages</h1>
          <section className={`${card} p-5 sm:p-7`}>
            <p className="flex items-center gap-2 font-head text-xl font-bold text-ink">
              <MessageSquare className="h-5 w-5 text-lime-deep" aria-hidden="true" /> La messagerie est celle de ton équipe
            </p>
            <p className="mt-2 text-sm text-ink-soft">
              Invite un collègue pour discuter avec lui et vous envoyer des appels d'offres. Pro : toi + 1 invité. Entreprise : toi + 3. Les messages ne sont visibles que par les membres de l'équipe.
            </p>
            <a href="/app/equipe" className="mt-5 inline-flex min-h-11 items-center justify-center rounded-md bg-lime px-5 text-sm font-semibold text-ink hover:bg-[#9ccc65]">
              Aller à mon équipe
            </a>
          </section>
        </div>
      )}

      {data?.hasTeam && !open && (
        <div className="space-y-5">
          <div>
            <h1 className="font-head text-3xl font-bold text-ink">Messages</h1>
            <p className="mt-1 text-ink-soft">Écris à ton équipe. Les messages privés ne sont lus que par les deux personnes concernées.</p>
          </div>
          <ConversationList conversations={data.conversations} team={data.team} onOpen={(c) => navigate(routeOf(c))} />
        </div>
      )}

      {data?.hasTeam && open && !current && (
        <div className="space-y-4">
          <p className="text-ink-soft">Cette conversation n'existe pas (ou la personne ne fait plus partie de ton équipe).</p>
          <button type="button" onClick={() => navigate("/app/messages")} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-ink hover:bg-line">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Retour aux messages
          </button>
        </div>
      )}

      {data?.hasTeam && current && <Thread key={open ?? ""} info={current} team={data.team} onBack={() => navigate("/app/messages")} onSent={() => void load()} />}
    </Frame>
  );
}
