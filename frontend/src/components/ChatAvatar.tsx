import { useEffect, useState } from "react";
import { TeamIcon } from "./icons/NavIcons";
import type { ChatTeam, ConversationInfo } from "../lib/api";

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";

// Rond façon WhatsApp : photo si elle existe (ou logo du salon), sinon initiales ; le salon sans logo garde l'icône d'équipe.
export function Avatar({ name, src, team = false, size = "h-12 w-12" }: { name: string; src?: string | null; team?: boolean; size?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  if (src && !broken) {
    return <img src={src} alt="" aria-hidden="true" onError={() => setBroken(true)} className={`${size} shrink-0 rounded-full border border-line bg-white object-cover`} />;
  }
  return (
    <span aria-hidden="true" className={`flex ${size} shrink-0 items-center justify-center rounded-full text-sm font-bold ${team ? "bg-darker text-lime" : "bg-lime/25 text-lime-deep"}`}>
      {team ? <TeamIcon className="h-5 w-5" /> : initials(name)}
    </span>
  );
}

// Le salon porte le nom de l'entreprise (une fois « Mon entreprise » enregistré), sinon « Salon de l'équipe ».
export const titleOf = (c: ConversationInfo, team: ChatTeam) => (c.kind === "team" ? team.name || "Salon de l'équipe" : (c.withUser?.name ?? "Membre"));
export const avatarOf = (c: ConversationInfo, team: ChatTeam) => (c.kind === "team" ? team.logoUrl : (c.withUser?.avatarUrl ?? null));
