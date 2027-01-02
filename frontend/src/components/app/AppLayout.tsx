import { useState } from "react";
import ProfileAlert from "./ProfileAlert";
import { useNavigate, useLocation } from "react-router-dom";
import { iconOf } from "../icons/CardIcon";
import type { MyProfile } from "../../lib/api";
import Shell, { type BottomNavItem, type NavItem } from "./Shell";
import WalletIcon from "../icons/WalletIcon";
import BidderSidebar from "./BidderSidebar";
import { OrganisationIcon } from "../icons/MenuImages";
import { adminHref } from "../../lib/urls";

// Icônes du menu : images de Kevin, les mêmes sur ordinateur et sur téléphone.
const BookmarkIcon = iconOf("favoris");
const GlobeIcon = iconOf("world");
const HouseIcon = iconOf("accueil");
const MegaphoneIcon = iconOf("annonce");
const RadarIcon = iconOf("radar");
const RocketIcon = iconOf("projets");
const TrophyIcon = iconOf("awards");
const MessageSquareIcon = iconOf("messages");

// Pages qui s'affichent dans la colonne centrale (adresses /app/sources, /app/acheteurs, /app/resultats, /app/radar, /app/alertes, /app/solde).
export const SECTIONS = ["monde", "sources", "acheteurs", "projets", "resultats", "radar", "alertes", "solde", "compte", "organisation", "emetteur", "equipe", "profil", "candidature"] as const;
export type Section = (typeof SECTIONS)[number];
export function sectionOf(pathname: string): Section | null {
  const first = /^\/app\/([^/]+)/.exec(pathname)?.[1];
  return (SECTIONS as readonly string[]).includes(first ?? "") ? (first as Section) : null;
}

export type Tab = "pour-toi" | "notifications" | "mes-sources" | "enregistres";

const COLLAPSED_KEY = "makony:bidder-menu";
function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

// Cadre de l'accueil connecté, inspiré de Facebook : barre du haut (logo, recherche, compte), raccourcis à gauche
// (ordinateur), colonne de droite (grand écran) et barre du bas (mobile). Couche fine au-dessus de la coquille
// partagée (Shell.tsx, 10/10/2026) : ne fournit que ce qui est propre à cet espace (la liste des liens, les
// placeholders de recherche...), la plomberie (en-tête, grille, mode sombre) vit dans Shell.
export default function AppLayout({
  me,
  tab,
  onTab,
  search,
  onSearch,
  onLogout,
  right,
  alertBadge = 0,
  children,
}: {
  me: MyProfile;
  tab: Tab;
  onTab: (tab: Tab) => void;
  search: string;
  onSearch: (value: string) => void;
  onLogout: () => void;
  right: React.ReactNode;
  alertBadge?: number; // pastille de la cloche : notifications non lues + nouveaux AO dans les sources suivies
  children: React.ReactNode;
}) {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  function collapse(next: boolean) {
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
    } catch {
      // Navigation privée : le choix vaut pour cette visite.
    }
  }
  const section = sectionOf(useLocation().pathname);
  // L'annuaire (AOM World) regroupe les anciennes pages Sources et Acheteurs : elles allument le même onglet.
  const inWorld = section === "monde" || section === "sources" || section === "acheteurs" || (tab === "mes-sources" && !section);

  // Les liens vers les pages de l'espace (dans le fil, les fiches, la colonne de droite...) se chargent dans la colonne
  // centrale sans recharger le site ; les anciennes adresses (/sources, /acheteurs/x...) sont converties en /app/...
  function keepInApp(event: React.MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest("a");
    if (!link || link.target === "_blank") return;
    const href = link.getAttribute("href");
    if (!href || !href.startsWith("/")) return;
    // Les entreprises n'ont pas de page à part : /entreprises(/slug) va sous l'onglet Entreprises d'AOM World (06/10/2026, demande de Kevin).
    const path = /^\/entreprises(\/|$)/.test(href)
      ? `/app/monde${href}`
      : /^\/(monde|sources|acheteurs|projets|resultats|radar|alertes|solde|compte|organisation|emetteur|equipe|profil)(\/|$)/.test(href)
        ? `/app${href}`
        : /^\/app(\/|\?|$)/.test(href)
          ? href
          : null;
    if (!path) return;
    event.preventDefault();
    navigate(path);
    window.scrollTo({ top: 0 });
  }

  // Compte émetteur (27/12/2026) : son espace vient en premier dans les deux menus.
  const issuer = me.space === "emetteur";
  const issuerItem = { key: "emetteur", label: "Espace émetteur", Icon: MegaphoneIcon, active: section === "emetteur", onClick: () => navigate("/app/emetteur") };

  const navGroups: NavItem[][] = [
    ...(issuer ? [[issuerItem]] : []),
    [
      { key: "pour-toi", label: "Appels d'offres", Icon: HouseIcon, active: tab === "pour-toi" && !section, onClick: () => onTab("pour-toi") },
      { key: "enregistres", label: "Favoris", Icon: BookmarkIcon, active: tab === "enregistres" && !section, onClick: () => onTab("enregistres") },
    ],
    [
      { key: "projets", label: "AOM Projets", Icon: RocketIcon, active: section === "projets", onClick: () => navigate("/app/projets") },
      { key: "monde", label: "AOM World", Icon: GlobeIcon, active: inWorld, onClick: () => navigate("/app/monde") },
      { key: "resultats", label: "AOM Awards", Icon: TrophyIcon, active: section === "resultats", onClick: () => navigate("/app/resultats") },
      { key: "radar", label: "AOM Radar", Icon: RadarIcon, active: section === "radar", onClick: () => navigate("/app/radar") },
    ],
    [
      { key: "organisation", label: "Organisation", Icon: OrganisationIcon, active: section === "organisation", onClick: () => navigate("/app/organisation") },
      { key: "alertes", label: "Mes messages", Icon: MessageSquareIcon, active: section === "alertes", onClick: () => navigate("/app/alertes") },
      { key: "solde", label: "Mon solde", Icon: WalletIcon, active: section === "solde", onClick: () => navigate("/app/solde") },
    ],
  ];

  const bottomNav: BottomNavItem[] = [
    ...(issuer ? [{ ...issuerItem, short: "Publier" }] : []),
    { key: "pour-toi", label: "Appels d'offres", short: "Offres", Icon: HouseIcon, active: tab === "pour-toi" && !section, onClick: () => { onTab("pour-toi"); window.scrollTo({ top: 0, behavior: "smooth" }); } },
    // Favoris déplacé dans la barre du haut (08/10/2026, demande de Kevin) : cette place accueille AOM Radar.
    // Cinq entrées au plus : chez un émetteur, « Publier » prend cette place.
    ...(issuer ? [] : [{ key: "radar", label: "AOM Radar", short: "Radar", Icon: RadarIcon, active: section === "radar", onClick: () => navigate("/app/radar") }]),
    { key: "projets", label: "AOM Projets", short: "Projets", Icon: RocketIcon, active: section === "projets", onClick: () => navigate("/app/projets") },
    { key: "monde", label: "AOM World", short: "World", Icon: GlobeIcon, active: inWorld, onClick: () => navigate("/app/monde") },
    { key: "resultats", label: "AOM Awards", short: "Awards", Icon: TrophyIcon, active: section === "resultats", onClick: () => navigate("/app/resultats") },
  ];

  const placeholder = section === "monde" ? "Source, émetteur…" : section === "projets" ? "Projet, organisme…" : section === "radar" ? "Marché, organisme…" : "Rechercher";

  return (
    <Shell
      me={me}
      navGroups={navGroups}
      bottomNav={bottomNav}
      search={{
        value: search,
        onChange: onSearch,
        placeholder,
        mobilePlaceholder:
          section === "monde"
            ? "Rechercher une source, un émetteur ou une entreprise"
            : section === "resultats"
              ? "Rechercher une attribution"
              : section === "radar"
                ? "Rechercher un marché prévu"
                : section === "projets"
                  ? "Rechercher un projet"
                  : tab === "notifications" && !section
                    ? "Rechercher une notification"
                    : "Rechercher un appel d'offres",
      }}
      notifications={{ badge: alertBadge, active: tab === "notifications" && !section, onClick: () => onTab("notifications") }}
      // Favoris déplacé ici sur téléphone/tablette (08/10/2026, demande de Kevin) : libère une place dans la barre
      // du bas pour AOM Radar. Caché dès lg (via Shell, lg:hidden) : Favoris reste accessible par la colonne de
      // gauche et les icônes du centre sur ordinateur, pas besoin d'un 2e accès ici.
      mobileQuickAction={{ Icon: BookmarkIcon, label: "Favoris", active: tab === "enregistres" && !section, onClick: () => onTab("enregistres") }}
      modeSwitch={me.isAdmin ? { label: "Passer en mode admin", href: adminHref("/admin") } : undefined}
      onLogout={onLogout}
      sidebarCollapsed={collapsed}
      sidebar={(theme, toggleTheme) => (
        <BidderSidebar
          me={me}
          groups={navGroups}
          collapsed={collapsed}
          onCollapse={collapse}
          search={search}
          onSearch={onSearch}
          placeholder={placeholder}
          notifications={{ badge: alertBadge, active: tab === "notifications" && !section, onClick: () => onTab("notifications") }}
          onLogout={onLogout}
          theme={theme}
          onTheme={toggleTheme}
        />
      )}
      onContainerClick={keepInApp}
      right={right}
    >
      <ProfileAlert />
      {children}
    </Shell>
  );
}
