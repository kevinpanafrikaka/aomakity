import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link2, Send } from "lucide-react";
import { MailIcon } from "./icons/NavIcons";
import { ArrowLeft, Check, ChevronRight, LoaderCircle, X } from "./icons/ControlIcons";
import { Avatar, avatarOf, titleOf } from "./ChatAvatar";
import { fetchConversations, notifyMessagesChanged, sendChatMessage, type ChatTeam, type ConversationInfo } from "../lib/api";
import { hasSessionHint } from "../lib/session";

// Logo WhatsApp (pictogramme de marque, 24 px, en blanc sur pastille verte).
function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.05 21.78h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88zM20.46 3.49A11.8 11.8 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.9 11.9 0 0 0 5.69 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.17-3.49-8.42z" />
    </svg>
  );
}

// « Envoyer à mon équipe » (19/10/2026, demande de Kevin) : quand `tenderId` est fourni et que la personne a une équipe,
// une rangée au-dessus des trois tuiles ouvre le choix du destinataire (le salon, ou un coéquipier en privé), avec une note
// facultative. L'appel d'offres part comme carte jointe dans la messagerie (le message ne garde que son identifiant).
type TeamData = { team: ChatTeam; conversations: ConversationInfo[] };

// Fenêtre de partage (02/10/2026, demande de Kevin) : remplace le menu du système et la copie silencieuse par une carte
// qui s'ouvre dans l'application, avec trois façons de partager : copier le lien, WhatsApp, e-mail.
export default function ShareSheet({ open, onClose, url, title, text, onShared, tenderId }: { open: boolean; onClose: () => void; url: string; title: string; text?: string; onShared?: () => void; tenderId?: string }) {
  const [copied, setCopied] = useState(false);
  const [teamData, setTeamData] = useState<TeamData | null>(null);
  const [step, setStep] = useState<"main" | "team">("main");
  const [chosen, setChosen] = useState("team");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<ConversationInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Les coéquipiers (et leur photo) sont lus à l'ouverture, seulement pour une personne connectée.
  useEffect(() => {
    if (!open) return;
    setStep("main");
    setChosen("team");
    setNote("");
    setSentTo(null);
    setError(null);
    if (!tenderId || !hasSessionHint()) return;
    let alive = true;
    fetchConversations()
      .then((r) => alive && setTeamData(r.hasTeam ? { team: r.team, conversations: r.conversations } : null))
      .catch(() => alive && setTeamData(null));
    return () => {
      alive = false;
    };
  }, [open, tenderId]);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  const message = `${text ?? title}\n${url}`;
  const tile = "flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-line bg-white px-2 py-4 text-center text-[13px] font-semibold leading-tight text-ink transition-transform hover:border-lime active:scale-[0.97]";
  const badge = "flex h-12 w-12 items-center justify-center rounded-full text-white";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const area = document.createElement("textarea");
      area.value = url;
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
      } catch {
        // rien de plus à tenter
      }
      area.remove();
    }
    setCopied(true);
    onShared?.();
    setTimeout(() => onClose(), 900);
  }

  const keyOf = (c: ConversationInfo) => (c.kind === "team" ? "team" : (c.withUser?.userId ?? ""));
  const routeOf = (c: ConversationInfo) => (c.kind === "team" ? "/app/messages/salon" : `/app/messages/membre/${c.withUser?.userId ?? ""}`);
  const teamRow = teamData?.conversations.find((c) => c.kind === "team");

  async function sendToTeam() {
    if (!teamData || !tenderId || sending) return;
    const target = teamData.conversations.find((c) => keyOf(c) === chosen);
    if (!target) return;
    setSending(true);
    setError(null);
    try {
      const body = note.trim() || undefined;
      await sendChatMessage(target.kind === "team" ? { team: true, tenderId, body } : { withUserId: target.withUser!.userId, tenderId, body });
      setSentTo(target);
      onShared?.();
      notifyMessagesChanged();
      setTimeout(() => onClose(), 2200);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible. Réessaie.");
    } finally {
      setSending(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="presentation" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Partager" className="w-full max-w-md rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-head text-xl font-bold text-ink">{step === "team" ? "Envoyer à mon équipe" : "Partager"}</h2>
            <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="-mr-2 -mt-1 inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-soft hover:bg-line">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {step === "main" && (
          <>
            {teamData && teamRow && (
              <button type="button" onClick={() => setStep("team")} className="mt-5 flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5 text-left hover:border-lime">
                <Avatar name={titleOf(teamRow, teamData.team)} src={avatarOf(teamRow, teamData.team)} team size="h-10 w-10" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-ink">Envoyer à mon équipe</span>
                  <span className="block truncate text-xs text-ink-soft">{titleOf(teamRow, teamData.team)} ou un coéquipier, dans Messages</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-ink-soft" aria-hidden="true" />
              </button>
            )}
            <div className="mt-3 grid grid-cols-3 gap-3">
              <button type="button" onClick={() => void copy()} className={tile}>
                <span className={`${badge} ${copied ? "bg-[#4f7a22]" : "bg-ink"}`}>{copied ? <Check className="h-6 w-6" aria-hidden="true" /> : <Link2 className="h-6 w-6" aria-hidden="true" />}</span>
                {copied ? "Copié !" : "Copier le lien"}
              </button>
              <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" onClick={() => { onShared?.(); onClose(); }} className={tile}>
                <span className={`${badge} bg-[#25D366]`}>
                  <WhatsAppGlyph className="h-7 w-7" />
                </span>
                WhatsApp
              </a>
              <a href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(message)}`} onClick={() => { onShared?.(); onClose(); }} className={tile}>
                <span className={`${badge} bg-[#3b6fd8]`}>
                  <MailIcon className="h-6 w-6" aria-hidden="true" />
                </span>
                E-mail
              </a>
            </div>
          </>
        )}

        {step === "team" && teamData && (
          <div className="mt-4">
            {sentTo ? (
              <div className="py-6 text-center" role="status">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#4f7a22] text-white">
                  <Check className="h-6 w-6" aria-hidden="true" />
                </span>
                <p className="mt-3 font-semibold text-ink">Envoyé à {titleOf(sentTo, teamData.team)}</p>
                <a href={routeOf(sentTo)} className="mt-1 inline-block text-sm font-semibold text-lime-deep hover:underline">
                  Ouvrir la discussion
                </a>
              </div>
            ) : (
              <>
                <button type="button" onClick={() => setStep("main")} className="-ml-2 mb-2 inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Retour
                </button>
                <fieldset>
                  <legend className="sr-only">Destinataire</legend>
                  <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-white">
                    {teamData.conversations.map((c) => {
                      const key = keyOf(c);
                      return (
                        <li key={key}>
                          <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface">
                            <input type="radio" name="chat-target" value={key} checked={chosen === key} onChange={() => setChosen(key)} className="sr-only" />
                            <Avatar name={titleOf(c, teamData.team)} src={avatarOf(c, teamData.team)} team={c.kind === "team"} size="h-10 w-10" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-ink">{titleOf(c, teamData.team)}</span>
                              <span className="block text-xs text-ink-soft">{c.kind === "team" ? "Toute l'équipe" : "Message privé"}</span>
                            </span>
                            <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${chosen === key ? "border-lime bg-lime" : "border-line"}`}>
                              {chosen === key && <Check className="h-3 w-3 text-ink" />}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
                <label htmlFor="share-note" className="sr-only">
                  Ajouter une note (facultatif)
                </label>
                <textarea
                  id="share-note"
                  rows={2}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ajouter une note (facultatif)"
                  className="mt-3 w-full resize-none rounded-xl border border-line bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-ink-soft/60 focus:outline-none focus:ring-2 focus:ring-lime/40"
                />
                {error && (
                  <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {error}
                  </p>
                )}
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void sendToTeam()}
                  className="mt-3 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-5 text-[15px] font-semibold text-ink hover:bg-[#9ccc65] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {sending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-label="Envoi" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                  Envoyer l'appel d'offres
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
