import { Avatar, avatarOf, titleOf } from "./ChatAvatar";
import type { ChatTeam, ConversationInfo } from "../lib/api";

// Liste des conversations d'équipe (le salon + un privé avec chaque coéquipier). Partagée par la page « Messages » et par le bouton
// « Équipe » de Notifications (20/10/2026).

const card = "rounded-2xl border border-line bg-white shadow-[0_2px_24px_rgba(22,33,26,0.05)]";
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

export const routeOf = (c: ConversationInfo) => (c.kind === "team" ? "/app/messages/salon" : `/app/messages/membre/${c.withUser?.userId ?? ""}`);

export default function ConversationList({ conversations, team, onOpen }: { conversations: ConversationInfo[]; team: ChatTeam; onOpen: (c: ConversationInfo) => void }) {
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

