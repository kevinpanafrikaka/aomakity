import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, Bookmark, Globe, House, LogOut, Moon, Radar, Rocket, Search, Sun, Trophy, X, MessageSquare, Sparkles } from "lucide-react";
import type { MyProfile } from "../../lib/api";
import { getInitialTheme, storeTheme, type ThemeMode } from "../../lib/theme";

// Pages qui s'affichent dans la colonne centrale (adresses /app/sources, /app/acheteurs, /app/resultats, /app/radar, /app/alertes, /app/compte).
export const SECTIONS = ["monde", "sources", "acheteurs", "projets", "resultats", "radar", "alertes", "compte", "organisation", "profil"] as const;
export type Section = (typeof SECTIONS)[number];
export function sectionOf(pathname: string): Section | null {
  const first = /^\/app\/([^/]+)/.exec(pathname)?.[1];
  return (SECTIONS as readonly string[]).includes(first ?? "") ? (first as Section) : null;
}

export type Tab = "pour-toi" | "notifications" | "mes-sources" | "enregistres";

// Cadre de l'accueil connecté, inspiré de Facebook : barre du haut (logo, recherche, compte), raccourcis à gauche
// (ordinateur), colonne de droite (grand écran) et barre du bas (mobile).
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
  right: ReactNode;
  alertBadge?: number; // pastille de la cloche : notifications non lues + nouveaux AO dans les sources suivies
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const section = sectionOf(useLocation().pathname);
  // L'annuaire (AOM World) regroupe les anciennes pages Sources et Acheteurs : elles allument le même onglet.
  const inWorld = section === "monde" || section === "sources" || section === "acheteurs" || (tab === "mes-sources" && !section);
  const inputRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false); // téléphone : barre de recherche sur toute la largeur
  const [barHidden, setBarHidden] = useState(false); // téléphone : la barre du haut se cache quand on descend dans le fil
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme); // mode sombre (05/10/2026), scopé à cet espace — voir lib/theme.ts
  const toggleTheme = () => {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      storeTheme(next);
      return next;
    });
  };

  // Barre du haut masquée au défilement vers le bas, réaffichée dès qu'on remonte (téléphone et tablette seulement).
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (window.innerWidth >= 1024 || y < 80) setBarHidden(false);
      else if (y > last + 8) setBarHidden(true);
      else if (y < last - 8) setBarHidden(false);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menuOpen]);

  const pageLink = (active: boolean) =>
    `flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold ${active ? "bg-white text-ink shadow-sm" : "text-ink-soft hover:bg-white/70 hover:text-ink"}`;

  const initial = (me.firstName ?? "?").slice(0, 1).toUpperCase();
  // La photo personnelle de l'utilisateur, jamais le logo de l'entreprise — utilisée dans la barre du haut
  // (05/10/2026, demande de Kevin : navbar = photo perso, colonne de gauche = logo de l'entreprise, pas les deux).
  const personalAvatar = (size: string) =>
    me.avatarUrl ? <img src={me.avatarUrl} alt="" className={`${size} rounded-full object-cover`} /> : <span aria-hidden="true">{initial}</span>;
  // Colonne de gauche : Entreprise affiche le logo de l'entreprise (repli sur la photo, puis l'initiale) ; Free et Pro la photo.
  const sidebarAvatar = (size: string) =>
    me.plan === "entreprise" && me.companyLogoUrl ? (
      <img src={me.companyLogoUrl} alt="" className={`${size} rounded-full bg-white object-contain`} />
    ) : (
      personalAvatar(size)
    );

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
      : /^\/(monde|sources|acheteurs|projets|resultats|radar|alertes|compte|organisation|profil)(\/|$)/.test(href)
        ? `/app${href}`
        : /^\/app(\/|$)/.test(href)
          ? href
          : null;
    if (!path) return;
    event.preventDefault();
    navigate(path);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className={`min-h-screen bg-surface ${theme === "dark" ? "dark" : ""}`} onClick={keepInApp}>
      <header className={`sticky top-0 z-40 border-b border-line bg-white transition-transform duration-200 ${barHidden && !searchOpen && !menuOpen ? "-translate-y-full lg:translate-y-0" : ""}`}>
        {/* Les 6 icônes de navigation qu'il y avait ici au centre (09/10/2026 → 10/10/2026, retirées à la demande
            de Kevin, « améliore la disposition de la navbar ») faisaient double emploi avec la colonne de gauche,
            déjà visible en entier sur ordinateur et déjà pourvue de labels texte (ci-dessous, "Raccourcis") : le
            même lien était cliquable à deux endroits de l'écran pour rien, en icônes seules (donc à deviner) là où
            la colonne de gauche écrit le nom. Sur ordinateur, la barre du haut ne porte plus que la marque, la
            recherche et les icônes de compte — la navigation vit entièrement dans la colonne de gauche.
            La recherche a sa propre colonne (1fr, 10/10/2026, demande de Kevin : « rapproche le bouton Rechercher
            de l'icône de notification ») au lieu de n'être qu'un enfant flex plafonné en largeur à côté du logo :
            avant, une fois sa largeur maximale atteinte, l'espace restant jusqu'aux icônes de droite n'était occupé
            par rien, d'où l'écart visible. Sur mobile, la colonne du milieu ne compte pas (le label reste `hidden`,
            retiré de la grille) : seules les 2 colonnes logo/icônes du petit écran s'appliquent, comme avant. */}
        <div className="grid h-14 grid-cols-[1fr_auto] items-center gap-3 px-3 sm:grid-cols-[auto_1fr_auto] sm:gap-4 sm:px-4">
          <span className="select-none font-head text-xl font-bold tracking-tight text-ink sm:text-2xl">
            AOMakity<span className="text-lime">.</span>
          </span>

          <label className="relative hidden min-w-0 sm:block">
            <span className="sr-only">Rechercher un appel d'offres</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              placeholder={section === "monde" ? "Source, émetteur…" : section === "projets" ? "Projet, organisme…" : section === "radar" ? "Marché, organisme…" : "Rechercher"}
              className="h-10 w-full rounded-full border border-line bg-surface pl-10 pr-9 text-[15px] text-ink shadow-sm transition-colors placeholder:text-ink-soft hover:border-ink-soft/40 focus:border-lime focus:outline-2 focus:outline-lime"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearch("")}
                aria-label="Effacer la recherche"
                className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </label>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={search ? `Rechercher, recherche en cours : ${search}` : "Rechercher"}
              className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-surface text-ink hover:bg-line sm:hidden"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
              {search && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-lime ring-2 ring-white" aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={() => onTab("notifications")}
              aria-label={alertBadge > 0 ? `Notifications, ${alertBadge} non lues` : "Notifications"}
              aria-current={tab === "notifications" && !section ? "page" : undefined}
              className={`relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-line ${tab === "notifications" && !section ? "bg-white ring-2 ring-lime" : "bg-surface"}`}
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              {alertBadge > 0 && (
                <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-5 text-white">
                  {alertBadge > 99 ? "99+" : alertBadge}
                </span>
              )}
            </button>
            {/* Favoris déplacé ici sur téléphone/tablette (08/10/2026, demande de Kevin) : libère une place dans la
                barre du bas pour AOM Radar. Caché dès lg : Favoris reste accessible par la colonne de gauche et les
                icônes du centre sur ordinateur, pas besoin d'un 2e accès ici. */}
            <button
              type="button"
              onClick={() => onTab("enregistres")}
              aria-label="Favoris"
              aria-current={tab === "enregistres" && !section ? "page" : undefined}
              className={`relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-line lg:hidden ${tab === "enregistres" && !section ? "bg-white ring-2 ring-lime" : "bg-surface"}`}
            >
              <Bookmark className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setMenuOpen((open) => !open);
                }}
                aria-label="Menu du compte"
                aria-expanded={menuOpen}
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-darker font-bold text-white"
              >
                {personalAvatar("h-10 w-10")}
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-12 w-56 rounded-xl border border-line bg-white p-1.5 shadow-lg">
                  <a href="/app/profil" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mon profil</a>
                  {me.plan === "entreprise" && (
                    <a href="/app/organisation" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mon entreprise</a>
                  )}
                  <a href="/app/alertes" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mes messages</a>
                  <a href="/app/compte" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mon abonnement</a>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleTheme();
                    }}
                    aria-pressed={theme === "dark"}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface"
                  >
                    <span className="flex items-center gap-2">
                      {theme === "dark" ? <Moon className="h-4 w-4 text-lime" aria-hidden="true" /> : <Sun className="h-4 w-4 text-lime" aria-hidden="true" />}
                      Mode sombre
                    </span>
                    <span className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${theme === "dark" ? "bg-lime" : "bg-line"}`}>
                      <span className={`h-4 w-4 rounded-full bg-[#ffffff] shadow transition-transform ${theme === "dark" ? "translate-x-4" : "translate-x-0"}`} />
                    </span>
                  </button>
                  <div className="my-1 border-t border-line" />
                  <button type="button" onClick={onLogout} className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">
                    <LogOut className="h-4 w-4" aria-hidden="true" /> Se déconnecter
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        {searchOpen && (
          <div className="absolute inset-0 z-50 flex items-center gap-2 bg-white px-3 sm:hidden">
            <label className="relative flex-1">
              <span className="sr-only">Rechercher un appel d'offres</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
              <input
                autoFocus
                type="search"
                value={search}
                onChange={(event) => onSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                    setSearchOpen(false);
                  }
                }}
                placeholder={section === "monde" ? "Rechercher une source, un émetteur ou une entreprise" : section === "resultats" ? "Rechercher une attribution" : section === "radar" ? "Rechercher un marché prévu" : section === "projets" ? "Rechercher un projet" : tab === "notifications" && !section ? "Rechercher une notification" : "Rechercher un appel d'offres"}
                className="h-10 w-full rounded-full bg-surface pl-9 pr-4 text-[15px] text-ink placeholder:text-ink-soft focus:outline-2 focus:outline-lime"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                onSearch("");
                setSearchOpen(false);
              }}
              className="inline-flex min-h-11 cursor-pointer items-center px-2 text-sm font-semibold text-ink-soft hover:text-ink"
            >
              Annuler
            </button>
          </div>
        )}
      </header>

      <div className="mx-auto grid gap-5 px-3 pb-28 pt-4 sm:px-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:pb-10 xl:max-w-none xl:grid-cols-[minmax(240px,1fr)_minmax(0,680px)_minmax(280px,1fr)] xl:gap-6">
        <nav aria-label="Raccourcis" className="hidden lg:block">
          {/* top/hauteur alignés sur la marge propre à la carte d'accueil de la 2e colonne (mt-4 de HERO_SECTION,
              voir HeroParts.tsx) : sans ce +16px, « Appels d'offres » démarrait plus haut que la carte (05/10/2026,
              demande de Kevin). Même ajustement sur la colonne de droite, plus bas. */}
          <div className="sticky top-[88px] flex h-[calc(100vh-104px)] flex-col xl:w-[260px]">
            {/* Regroupée en 3 familles (10/10/2026, demande de Kevin après « que penses-tu des onglets de la 1ère
                colonne ? ») : avant, les 8 liens étaient à plat, sans rien pour distinguer ton fil perso, les 4
                modules AOM (déjà signalés par leur préfixe commun dans le texte, mais pas à l'œil) et les pages de
                compte — un filet discret (même style que celui qui sépare déjà la carte-compte plus bas) marque
                chaque famille sans ajouter de bruit visuel. */}
            <div className="space-y-4">
              {(
                [
                  [
                    { key: "pour-toi", label: "Appels d'offres", Icon: House, active: tab === "pour-toi" && !section, onClick: () => onTab("pour-toi") },
                    { key: "enregistres", label: "Favoris", Icon: Bookmark, active: tab === "enregistres" && !section, onClick: () => onTab("enregistres") },
                  ],
                  [
                    { key: "projets", label: "AOM Projets", Icon: Rocket, active: section === "projets", onClick: () => navigate("/app/projets") },
                    { key: "monde", label: "AOM World", Icon: Globe, active: inWorld, onClick: () => navigate("/app/monde") },
                    { key: "resultats", label: "AOM Awards", Icon: Trophy, active: section === "resultats", onClick: () => navigate("/app/resultats") },
                    { key: "radar", label: "AOM Radar", Icon: Radar, active: section === "radar", onClick: () => navigate("/app/radar") },
                  ],
                  [
                    { key: "alertes", label: "Mes messages", Icon: MessageSquare, active: section === "alertes", onClick: () => navigate("/app/alertes") },
                    { key: "compte", label: "Mon abonnement", Icon: Sparkles, active: section === "compte", onClick: () => navigate("/app/compte") },
                  ],
                ] as const
              ).map((group, i) => (
                <ul key={i} className={`space-y-1 ${i > 0 ? "border-t border-line pt-4" : ""}`}>
                  {group.map(({ key, label, Icon, active, onClick }) => (
                    <li key={key}>
                      <button type="button" onClick={onClick} aria-current={active ? "page" : undefined} className={`w-full cursor-pointer text-left ${pageLink(active)}`}>
                        <Icon className="h-5 w-5 text-lime" aria-hidden="true" /> {label}
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
            </div>

            {/* Carte compte (05/10/2026, demande de Kevin) : repère discret façon sélecteur de compte
                (Slack/Linear) plutôt qu'un lien de navigation parmi les autres — mt-auto la pousse au plus
                bas de la colonne, séparée des raccourcis par un filet. */}
            <a
              href={me.plan === "entreprise" ? "/app/organisation" : "/app/profil"}
              className="mt-auto flex items-center gap-3 rounded-xl border-t border-line bg-surface p-2.5 pt-4 transition-colors hover:bg-lime/10"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-darker text-sm font-bold text-white">
                {sidebarAvatar("h-10 w-10")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-ink">
                  {me.plan === "entreprise" && me.companyName ? me.companyName : (me.firstName ?? "Mon profil")}
                </span>
                {me.plan === "entreprise" && me.companyName && me.firstName && (
                  <span className="block truncate text-xs text-ink-soft">
                    {me.firstName} · <span className="capitalize">{me.plan}</span>
                  </span>
                )}
              </span>
            </a>
          </div>
        </nav>

        <main className="min-w-0">{children}</main>

        <aside className="hidden xl:block" aria-label="Suggestions">
          {/* Contenu limité (05/10/2026, demande de Kevin) : pas de défilement propre à la colonne, le
              défilement de la page reste piloté par le fil central — plus agréable pour l'utilisateur. */}
          <div className="sticky top-[88px] w-full max-w-[340px] space-y-4">{right}</div>
        </aside>
      </div>

      <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white lg:hidden">
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {[
            { label: "Offres", full: "Appels d'offres", Icon: House, active: tab === "pour-toi" && !section, badge: 0, onClick: () => { onTab("pour-toi"); window.scrollTo({ top: 0, behavior: "smooth" }); } },
            // Favoris déplacé dans la barre du haut (08/10/2026, demande de Kevin) : cette place accueille AOM Radar.
            { label: "Radar", full: "AOM Radar", Icon: Radar, active: section === "radar", badge: 0, onClick: () => navigate("/app/radar") },
            { label: "Projets", full: "AOM Projets", Icon: Rocket, active: section === "projets", badge: 0, onClick: () => navigate("/app/projets") },
            { label: "World", full: "AOM World", Icon: Globe, active: inWorld, badge: 0, onClick: () => navigate("/app/monde") },
            { label: "Awards", full: "AOM Awards", Icon: Trophy, active: section === "resultats", badge: 0, onClick: () => navigate("/app/resultats") },
          ].map(({ label, full, Icon, active, badge, onClick }) => (
            <li key={label}>
              <button
                type="button"
                onClick={onClick}
                aria-current={active ? "page" : undefined}
                aria-label={badge > 0 ? `${full}, ${badge} non lues` : full}
                className={`flex h-16 w-full cursor-pointer flex-col items-center justify-center gap-1 text-[10px] font-semibold ${active ? "text-ink" : "text-ink-soft"}`}
              >
                <span className="relative">
                  <Icon className={`h-6 w-6 ${active ? "text-lime" : ""}`} aria-hidden="true" />
                  {badge > 0 && (
                    <span className="absolute -right-2 -top-1.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-5 text-white">{badge > 99 ? "99+" : badge}</span>
                  )}
                </span>
                {label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
