import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { Bell, ChevronDown, ChevronRight, LogOut, Moon, Search, Sun, X } from "lucide-react";
import { teamTabLabel, type MyProfile } from "../../lib/api";
import { getInitialTheme, storeTheme, type ThemeMode } from "../../lib/theme";

// Coquille partagée (10/10/2026, extraite d'AppLayout.tsx à la demande de Kevin pour la version admin, « option
// B ») : en-tête collé en haut, grille à 3 colonnes, mode sombre, barre du bas mobile — tout ce qui ne dépend pas
// de ce qu'on parcourt. Ce que montre la colonne de gauche (et la barre du bas) vient des props `navGroups` /
// `bottomNav`, pas écrit en dur ici : AppLayout.tsx (l'espace existant) et AdminLayout.tsx (nouveau) sont chacun
// de petites couches au-dessus qui ne font que fournir ces listes. Toute retouche à l'en-tête, à la grille ou au
// mode sombre ne se fait donc plus qu'à un seul endroit pour les deux espaces.

export interface NavItem {
  key: string;
  label: string;
  Icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  active: boolean;
  onClick: () => void;
  badge?: number; // pastille (ex. messages non lus)
}

export interface BottomNavItem extends NavItem {
  short: string; // libellé court affiché sous l'icône dans la barre du bas
}

// Familles repliables de la colonne de gauche (19/10/2026) : l'état (titres repliés) est mémorisé sur l'appareil.
const NAV_COLLAPSED_KEY = "makony:nav-collapsed";
function readCollapsed(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(NAV_COLLAPSED_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export default function Shell({
  me,
  navGroups,
  groupTitles,
  subscriptionLink,
  bottomNav,
  search,
  notifications,
  mobileQuickAction,
  modeSwitch,
  unreadMessages = 0,
  singleColumn,
  onLogout,
  onContainerClick,
  right,
  children,
}: {
  me: MyProfile;
  navGroups: NavItem[][]; // colonne de gauche (ordinateur) : groupes séparés par un filet discret
  groupTitles?: string[]; // même ordre que navGroups : si fourni, chaque groupe a un titre et se replie (l'élément actif reste visible)
  subscriptionLink?: { active: boolean; onClick: () => void }; // la pastille du forfait dans la carte compte mène à « Mon abonnement »
  bottomNav?: BottomNavItem[]; // barre du bas (mobile/tablette, 5 entrées au plus) ; omise = pas de barre
  search?: { value: string; onChange: (value: string) => void; placeholder: string; mobilePlaceholder: string };
  notifications?: { badge: number; active: boolean; onClick: () => void };
  mobileQuickAction?: { Icon: NavItem["Icon"]; label: string; active: boolean; onClick: () => void }; // bouton rapide entre la recherche et la cloche, mobile/tablette seulement
  unreadMessages?: number; // messages d'équipe non lus : pastille sur l'avatar et dans le menu du compte
  modeSwitch?: { label: string; href: string }; // entrée de menu type « Passer en mode admin » / « Revenir à mon espace »
  // Abandonne la 3e colonne (12/10/2026, demande de Kevin pour l'admin) : la colonne centrale et la colonne de
  // droite fusionnent en une seule, large, sur toute la largeur restante — plus de plafond à 680px ni de colonne
  // « Suggestions » vide. L'espace normal (AppLayout) ne passe jamais cette prop, donc rien n'y change.
  singleColumn?: boolean;
  onLogout: () => void;
  onContainerClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
  right?: ReactNode;
  children: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false); // téléphone : barre de recherche sur toute la largeur
  const [barHidden, setBarHidden] = useState(false); // téléphone : la barre du haut se cache quand on descend dans le fil
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(readCollapsed);
  const toggleGroup = (title: string) =>
    setCollapsed((current) => {
      const next = { ...current, [title]: !current[title] };
      try {
        localStorage.setItem(NAV_COLLAPSED_KEY, JSON.stringify(next));
      } catch {
        // stockage indisponible : le repli ne sera simplement pas mémorisé
      }
      return next;
    });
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
    `flex min-h-10 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold ${active ? "bg-white text-ink shadow-sm" : "text-ink-soft hover:bg-white/70 hover:text-ink"}`;

  const initial = (me.firstName ?? "?").slice(0, 1).toUpperCase();
  // La photo personnelle de l'utilisateur, jamais le logo de l'entreprise — utilisée dans la barre du haut
  // (05/10/2026, demande de Kevin : navbar = photo perso, colonne de gauche = logo de l'entreprise, pas les deux).
  const personalAvatar = (size: string) =>
    me.avatarUrl ? <img src={me.avatarUrl} alt="" className={`${size} rounded-full object-cover`} /> : <span aria-hidden="true">{initial}</span>;
  // Colonne de gauche : Entreprise affiche le logo de l'entreprise (repli sur la photo, puis l'initiale) ; Free et Pro la photo.
  const showCompany = me.plan === "entreprise" && !!me.companyName;
  const planLabel = me.plan === "free" ? "Free" : me.plan === "pro" ? "Pro" : "Entreprise";
  const sidebarAvatar = (size: string) =>
    me.plan === "entreprise" && me.companyLogoUrl ? (
      <img src={me.companyLogoUrl} alt="" className={`${size} rounded-full bg-white object-contain`} />
    ) : (
      personalAvatar(size)
    );

  return (
    <div className={`min-h-screen bg-surface ${theme === "dark" ? "dark" : ""}`} onClick={onContainerClick}>
      <header className={`sticky top-0 z-40 border-b border-line bg-white transition-transform duration-200 ${barHidden && !searchOpen && !menuOpen ? "-translate-y-full lg:translate-y-0" : ""}`}>
        <div className="grid h-14 grid-cols-[1fr_auto] items-center gap-3 px-3 sm:grid-cols-[auto_1fr_auto] sm:gap-4 sm:px-4">
          <span className="select-none font-head text-xl font-bold tracking-tight text-ink sm:text-2xl">
            AOMakity<span className="text-lime">.</span>
          </span>

          {search && (
            <label className="relative hidden min-w-0 sm:block">
              <span className="sr-only">{search.placeholder}</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                value={search.value}
                onChange={(event) => search.onChange(event.target.value)}
                placeholder={search.placeholder}
                className="h-10 w-full rounded-full border border-line bg-surface pl-10 pr-9 text-[15px] text-ink shadow-sm transition-colors placeholder:text-ink-soft hover:border-ink-soft/40 focus:border-lime focus:outline-2 focus:outline-lime"
              />
              {search.value && (
                <button
                  type="button"
                  onClick={() => search.onChange("")}
                  aria-label="Effacer la recherche"
                  className="absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </label>
          )}
          {!search && <div className="hidden sm:block" />}

          <div className="flex items-center justify-end gap-2">
            {search && (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label={search.value ? `Rechercher, recherche en cours : ${search.value}` : "Rechercher"}
                className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-surface text-ink hover:bg-line sm:hidden"
              >
                <Search className="h-5 w-5" aria-hidden="true" />
                {search.value && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-lime ring-2 ring-white" aria-hidden="true" />}
              </button>
            )}
            {notifications && (
              <button
                type="button"
                onClick={notifications.onClick}
                aria-label={notifications.badge > 0 ? `Notifications, ${notifications.badge} non lues` : "Notifications"}
                aria-current={notifications.active ? "page" : undefined}
                className={`relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-line ${notifications.active ? "bg-white ring-2 ring-lime" : "bg-surface"}`}
              >
                <Bell className="h-5 w-5" aria-hidden="true" />
                {notifications.badge > 0 && (
                  <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-5 text-white">
                    {notifications.badge > 99 ? "99+" : notifications.badge}
                  </span>
                )}
              </button>
            )}
            {mobileQuickAction && (
              <button
                type="button"
                onClick={mobileQuickAction.onClick}
                aria-label={mobileQuickAction.label}
                aria-current={mobileQuickAction.active ? "page" : undefined}
                className={`relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-line lg:hidden ${mobileQuickAction.active ? "bg-white ring-2 ring-lime" : "bg-surface"}`}
              >
                <mobileQuickAction.Icon className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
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
              {unreadMessages > 0 && !menuOpen && <span aria-hidden="true" className="pointer-events-none absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-red-600" />}
              {menuOpen && (
                <div className="absolute right-0 top-12 w-56 rounded-xl border border-line bg-white p-1.5 shadow-lg">
                  <a href="/app/messages" className="flex min-h-11 items-center justify-between rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">
                    Messages
                    {unreadMessages > 0 && <span className="rounded-full bg-lime px-2 text-xs font-bold leading-5 text-ink">{unreadMessages > 99 ? "99+" : unreadMessages}</span>}
                  </a>
                  <a href="/app/profil" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mon profil</a>
                  <a href="/app/organisation" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mon entreprise</a>
                  <a href="/app/equipe" title={teamTabLabel(me)} className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface"><span className="truncate">{teamTabLabel(me)}</span></a>
                  <a href="/app/alertes" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mes alertes</a>
                  <a href="/app/compte" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mon abonnement</a>
                  {modeSwitch && (
                    <a href={modeSwitch.href} className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">{modeSwitch.label}</a>
                  )}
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
        {search && searchOpen && (
          <div className="absolute inset-0 z-50 flex items-center gap-2 bg-white px-3 sm:hidden">
            <label className="relative flex-1">
              <span className="sr-only">{search.mobilePlaceholder}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
              <input
                autoFocus
                type="search"
                value={search.value}
                onChange={(event) => search.onChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                    setSearchOpen(false);
                  }
                }}
                placeholder={search.mobilePlaceholder}
                className="h-10 w-full rounded-full bg-surface pl-9 pr-4 text-[15px] text-ink placeholder:text-ink-soft focus:outline-2 focus:outline-lime"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                search.onChange("");
                setSearchOpen(false);
              }}
              className="inline-flex min-h-11 cursor-pointer items-center px-2 text-sm font-semibold text-ink-soft hover:text-ink"
            >
              Annuler
            </button>
          </div>
        )}
      </header>

      <div
        className={`mx-auto grid gap-5 px-3 pb-28 pt-4 sm:px-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:pb-10 ${
          singleColumn ? "" : "xl:max-w-none xl:grid-cols-[minmax(240px,1fr)_minmax(0,680px)_minmax(280px,1fr)] xl:gap-6"
        }`}
      >
        <nav aria-label="Raccourcis" className="hidden lg:block">
          {/* top/hauteur alignés sur la marge propre à la carte d'accueil de la 2e colonne (mt-4 de HERO_SECTION,
              voir HeroParts.tsx) : sans ce +16px, le 1er lien démarrait plus haut que la carte (05/10/2026,
              demande de Kevin). Même ajustement sur la colonne de droite, plus bas. */}
          {/* Colonne de gauche, version « Claude / ChatGPT » (19/10/2026, demande de Kevin) : la carte compte est COLLÉE EN BAS
              et ne bouge pas ; seule la liste des familles défile au-dessus, sans jamais passer sous la carte (le défilement est
              dans un bloc à part, `min-h-0 flex-1 overflow-y-auto`). Le forfait en pastille mène à « Mon abonnement ». */}
          <div className="sticky top-[88px] flex h-[calc(100vh-104px)] flex-col xl:w-[260px]">
            <div className="min-h-0 flex-1 overflow-y-auto pr-1 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]">
            {/* Regroupée en familles (10/10/2026, demande de Kevin après « que penses-tu des onglets de la 1ère
                colonne ? ») : un filet discret sépare chaque groupe, ou, quand `groupTitles` est fourni, un titre
                repliable (19/10/2026) ; un groupe replié montre quand même la page ouverte et le total des pastilles. */}
            <div>
              {navGroups.map((group, i) => {
                const title = groupTitles?.[i];
                const isCollapsed = !!title && !!collapsed[title];
                const shown = isCollapsed ? group.filter((item) => item.active) : group;
                const hiddenBadges = isCollapsed ? group.filter((item) => !item.active).reduce((sum, item) => sum + (item.badge ?? 0), 0) : 0;
                return (
                  <div key={title ?? i} className={!title && i > 0 ? "mt-3 border-t border-line pt-3" : ""}>
                    {title && (
                      <button
                        type="button"
                        onClick={() => toggleGroup(title)}
                        aria-expanded={!isCollapsed}
                        className="flex w-full cursor-pointer items-center gap-1.5 rounded-md px-3 pb-1 pt-3 text-left text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink-soft hover:text-ink"
                      >
                        {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span className="flex-1">{title}</span>
                        {hiddenBadges > 0 && <span className="rounded-full bg-lime px-2 text-xs font-bold leading-5 text-ink normal-case tracking-normal" aria-label={`${hiddenBadges} non lu${hiddenBadges > 1 ? "s" : ""}`}>{hiddenBadges > 99 ? "99+" : hiddenBadges}</span>}
                      </button>
                    )}
                    <ul className="space-y-0.5">
                      {shown.map(({ key, label, Icon, active, onClick, badge }) => (
                        <li key={key}>
                          <button type="button" onClick={onClick} aria-current={active ? "page" : undefined} title={label} className={`w-full cursor-pointer text-left ${pageLink(active)}`}>
                            <Icon className="h-5 w-5 shrink-0 text-lime" aria-hidden="true" />
                            <span className="min-w-0 flex-1 truncate">{label}</span>
                            {badge ? <span className="shrink-0 rounded-full bg-lime px-2 text-xs font-bold leading-5 text-ink" aria-label={`${badge} non lu${badge > 1 ? "s" : ""}`}>{badge > 99 ? "99+" : badge}</span> : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
            </div>

            <div className="mt-2 border-t border-line pt-2">
            <div className="flex shrink-0 items-center gap-2 rounded-xl bg-surface p-2">
              <a href={me.plan === "entreprise" ? "/app/organisation" : "/app/profil"} aria-label="Mon profil" className="inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-darker text-sm font-bold text-white">
                {sidebarAvatar("h-10 w-10")}
              </a>
              <div className="min-w-0 flex-1">
                {/* « Prénom | Forfait » (19/10/2026, demande de Kevin) : le forfait est collé au PRÉNOM de la personne, jamais au nom
                    de l'entreprise. Entreprise : nom de l'entreprise sur la 1re ligne, « Prénom | Entreprise » dessous ; Free et Pro :
                    « Prénom | Pro » sur la 1re ligne. Le prénom se tronque, le forfait reste visible ; un clic sur le forfait ouvre
                    « Mon abonnement ». */}
                {showCompany && (
                  <a href="/app/organisation" className="block truncate text-sm font-bold leading-tight text-ink hover:underline">
                    {me.companyName}
                  </a>
                )}
                <div className={showCompany ? "mt-0.5 flex items-baseline gap-1 text-xs leading-tight text-ink-soft" : "flex items-baseline gap-1 text-sm leading-tight"}>
                  <a href="/app/profil" className={`min-w-0 truncate ${showCompany ? "" : "font-bold text-ink"} hover:underline`}>
                    {me.firstName ?? "Mon profil"}
                  </a>
                  <span className="shrink-0 text-ink-soft/60" aria-hidden="true">|</span>
                  {subscriptionLink ? (
                    <button
                      type="button"
                      onClick={subscriptionLink.onClick}
                      title="Mon abonnement"
                      aria-label={`Mon abonnement : forfait ${planLabel}`}
                      aria-current={subscriptionLink.active ? "page" : undefined}
                      className={`shrink-0 cursor-pointer font-semibold hover:underline ${showCompany ? "text-xs" : "text-[13px]"} ${subscriptionLink.active ? "text-lime-deep underline" : "text-ink-soft"}`}
                    >
                      {planLabel}
                    </button>
                  ) : (
                    <span className={`shrink-0 font-semibold text-ink-soft ${showCompany ? "text-xs" : "text-[13px]"}`}>{planLabel}</span>
                  )}
                </div>
              </div>
            </div>
            </div>
          </div>
        </nav>

        <main className="min-w-0">{children}</main>

        {!singleColumn && (
          <aside className="hidden xl:block" aria-label="Suggestions">
            {/* Contenu limité (05/10/2026, demande de Kevin) : pas de défilement propre à la colonne, le
                défilement de la page reste piloté par le fil central — plus agréable pour l'utilisateur. */}
            <div className="sticky top-[88px] w-full max-w-[340px] space-y-4">{right}</div>
          </aside>
        )}
      </div>

      {bottomNav && bottomNav.length > 0 && (
        <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white lg:hidden">
          <ul className="mx-auto grid max-w-md" style={{ gridTemplateColumns: `repeat(${bottomNav.length}, minmax(0, 1fr))` }}>
            {bottomNav.map(({ key, label, short, Icon, active, onClick }) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={onClick}
                  aria-current={active ? "page" : undefined}
                  aria-label={label}
                  className={`flex h-16 w-full cursor-pointer flex-col items-center justify-center gap-1 text-[10px] font-semibold ${active ? "text-ink" : "text-ink-soft"}`}
                >
                  <Icon className={`h-6 w-6 ${active ? "text-lime" : ""}`} aria-hidden="true" />
                  {short}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
