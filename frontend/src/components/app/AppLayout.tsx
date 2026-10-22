import { useNavigate, useLocation } from "react-router-dom";
import { BellIcon, BookmarkIcon, EnvelopeIcon, GlobeIcon, RadarIcon, RocketIcon, TeamIcon, TrophyIcon } from "../icons/NavIcons";
import { teamTabLabel, type MyProfile } from "../../lib/api";
import { useUnreadMessages } from "../../lib/useUnreadMessages";
import Shell, { type BottomNavItem, type NavItem } from "./Shell";

// Pages qui s'affichent dans la colonne centrale (adresses /app/sources, /app/acheteurs, /app/resultats, /app/radar, /app/alertes, /app/compte).
export const SECTIONS = ["monde", "sources", "acheteurs", "projets", "resultats", "radar", "alertes", "compte", "organisation", "equipe", "profil", "messages"] as const;
export type Section = (typeof SECTIONS)[number];
export function sectionOf(pathname: string): Section | null {
  const first = /^\/app\/([^/]+)/.exec(pathname)?.[1];
  return (SECTIONS as readonly string[]).includes(first ?? "") ? (first as Section) : null;
}

export type Tab = "pour-toi" | "notifications" | "mes-sources" | "enregistres";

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
  const section = sectionOf(useLocation().pathname);
  const unreadMessages = useUnreadMessages();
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
      : /^\/(monde|sources|acheteurs|projets|resultats|radar|alertes|compte|organisation|equipe|profil|messages)(\/|$)/.test(href)
        ? `/app${href}`
        : /^\/app(\/|$)/.test(href)
          ? href
          : null;
    if (!path) return;
    event.preventDefault();
    navigate(path);
    window.scrollTo({ top: 0 });
  }

  // Trois familles repliables (19/10/2026, option A de Kevin) ; « Mon abonnement » n'est plus une ligne : c'est la pastille du forfait de la carte compte (subscriptionLink).
  const navGroups: NavItem[][] = [
    [
      { key: "pour-toi", label: "Appels d'offres", Icon: EnvelopeIcon, anim: "stamp", active: tab === "pour-toi" && !section, onClick: () => onTab("pour-toi") },
      { key: "enregistres", label: "Favoris", Icon: BookmarkIcon, anim: "twinkle", active: tab === "enregistres" && !section, onClick: () => onTab("enregistres") },
      { key: "projets", label: "AOM Projets", Icon: RocketIcon, anim: "launch", active: section === "projets", onClick: () => navigate("/app/projets") },
      { key: "radar", label: "AOM Radar", Icon: RadarIcon, anim: "sweep", active: section === "radar", onClick: () => navigate("/app/radar") },
    ],
    [
      { key: "monde", label: "AOM World", Icon: GlobeIcon, anim: "coin", active: inWorld, onClick: () => navigate("/app/monde") },
      { key: "resultats", label: "AOM Awards", Icon: TrophyIcon, anim: "sway", active: section === "resultats", onClick: () => navigate("/app/resultats") },
    ],
    [
      // « Messages » remplacé par « Alertes » (20/10/2026, demande de Kevin) : les discussions d'équipe sont dans Notifications (le menu du compte
      // ne les propose plus depuis le même jour). « Alertes » ouvre la page de réglages /app/alertes (« Mes alertes »).
      { key: "alertes", label: "Alertes", Icon: BellIcon, anim: "ring", active: section === "alertes", onClick: () => navigate("/app/alertes") },
      { key: "equipe", label: teamTabLabel(me), Icon: TeamIcon, anim: "hop", active: section === "equipe", onClick: () => navigate("/app/equipe") },
    ],
  ];

  const bottomNav: BottomNavItem[] = [
    { key: "pour-toi", label: "Appels d'offres", short: "Offres", Icon: EnvelopeIcon, anim: "stamp", active: tab === "pour-toi" && !section, onClick: () => { onTab("pour-toi"); window.scrollTo({ top: 0, behavior: "smooth" }); } },
    // Favoris déplacé dans la barre du haut (08/10/2026, demande de Kevin) : cette place accueille AOM Radar.
    { key: "radar", label: "AOM Radar", short: "Radar", Icon: RadarIcon, anim: "sweep", active: section === "radar", onClick: () => navigate("/app/radar") },
    { key: "projets", label: "AOM Projets", short: "Projets", Icon: RocketIcon, anim: "launch", active: section === "projets", onClick: () => navigate("/app/projets") },
    { key: "monde", label: "AOM World", short: "World", Icon: GlobeIcon, anim: "coin", active: inWorld, onClick: () => navigate("/app/monde") },
    { key: "resultats", label: "AOM Awards", short: "Awards", Icon: TrophyIcon, anim: "sway", active: section === "resultats", onClick: () => navigate("/app/resultats") },
  ];

  return (
    <Shell
      me={me}
      navGroups={navGroups}
      subscriptionLink={{ active: section === "compte", onClick: () => navigate("/app/compte") }}
      bottomNav={bottomNav}
      search={{
        value: search,
        onChange: onSearch,
        placeholder: section === "monde" ? "Source, émetteur…" : section === "projets" ? "Projet, organisme…" : section === "radar" ? "Marché, organisme…" : "Rechercher",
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
      notifications={{ badge: alertBadge + unreadMessages, active: tab === "notifications" && !section, onClick: () => onTab("notifications") }}
      // Favoris déplacé ici sur téléphone/tablette (08/10/2026, demande de Kevin) : libère une place dans la barre
      // du bas pour AOM Radar. Caché dès lg (via Shell, lg:hidden) : Favoris reste accessible par la colonne de
      // gauche et les icônes du centre sur ordinateur, pas besoin d'un 2e accès ici.
      mobileQuickAction={{ Icon: BookmarkIcon, label: "Favoris", active: tab === "enregistres" && !section, onClick: () => onTab("enregistres") }}
      modeSwitch={me.isAdmin ? { label: "Passer en mode admin", href: "/admin" } : undefined}
      onLogout={onLogout}
      onContainerClick={keepInApp}
      right={right}
    >
      {children}
    </Shell>
  );
}
