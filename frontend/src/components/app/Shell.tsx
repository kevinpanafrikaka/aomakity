import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { planName } from "../../lib/planNames";
import { LogOut, Moon, Search, Sun, X } from "lucide-react";
import { BellIcon } from "../icons/MenuImages";
import type { MyProfile } from "../../lib/api";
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
}

export interface BottomNavItem extends NavItem {
  short: string; // libellé court affiché sous l'icône dans la barre du bas
}

export default function Shell({
  me,
  navGroups,
  bottomNav,
  search,
  notifications,
  mobileQuickAction,
  modeSwitch,
  singleColumn,
  onLogout,
  onContainerClick,
  right,
  sidebar,
  sidebarCollapsed = false,
  children,
}: {
  me: MyProfile;
  navGroups: NavItem[][]; // colonne de gauche (ordinateur) : groupes séparés par un filet discret
  bottomNav?: BottomNavItem[]; // barre du bas (mobile/tablette, 5 entrées au plus) ; omise = pas de barre
  search?: { value: string; onChange: (value: string) => void; placeholder: string; mobilePlaceholder: string };
  notifications?: { badge: number; active: boolean; onClick: () => void };
  mobileQuickAction?: { Icon: NavItem["Icon"]; label: string; active: boolean; onClick: () => void }; // bouton rapide entre la recherche et la cloche, mobile/tablette seulement
  modeSwitch?: { label: string; href: string }; // entrée de menu type « Passer en mode admin » / « Revenir à mon espace »
  // Abandonne la 3e colonne (12/10/2026, demande de Kevin pour l'admin) : la colonne centrale et la colonne de
  // droite fusionnent en une seule, large, sur toute la largeur restante — plus de plafond à 680px ni de colonne
  // « Suggestions » vide. L'espace normal (AppLayout) ne passe jamais cette prop, donc rien n'y change.
  singleColumn?: boolean;
  onLogout: () => void;
  onContainerClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
  right?: ReactNode;
  // Menu de gauche fixe sur ordinateur, comme l'espace émetteur (02/01/2027, demande de Kevin) : remplace la barre du haut
  // et la colonne de raccourcis, et `right` devient un panneau sur toute la hauteur. L'admin ne le passe pas.
  sidebar?: (theme: ThemeMode, toggleTheme: () => void) => ReactNode;
  sidebarCollapsed?: boolean;
  children: ReactNode;
}) {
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

  return (
    <div className={`min-h-screen bg-surface ${theme === "dark" ? "dark" : ""} ${sidebar ? `lg:bg-white ${sidebarCollapsed ? "lg:pl-16" : "lg:pl-64"}` : ""}`} onClick={onContainerClick}>
      {sidebar?.(theme, toggleTheme)}
      <header className={`sticky top-0 z-40 border-b border-line bg-white transition-transform duration-200 ${sidebar ? "lg:hidden" : ""} ${barHidden && !searchOpen && !menuOpen ? "-translate-y-full lg:translate-y-0" : ""}`}>
        <div className="grid h-14 grid-cols-[1fr_auto] items-center gap-3 px-3 sm:grid-cols-[auto_1fr_auto] sm:gap-4 sm:px-4">
          <img src={theme === "dark" ? "/brand/logo-blanc.png" : "/brand/logo-sombre.png"} alt="AOMakity" width={150} height={30} className="h-6 w-auto select-none sm:h-7" />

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
                <BellIcon className="h-5 w-5" />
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
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-darker font-bold text-[#ffffff] dark:bg-[#3a4d3f]"
              >
                {personalAvatar("h-10 w-10")}
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-12 w-56 rounded-xl border border-line bg-white p-1.5 shadow-lg">
                  <a href="/app/profil" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mon profil</a>
                  <a href="/app/organisation" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mon entreprise</a>
                  {me.space === "emetteur" && (
                    <a href="/app/emetteur" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Espace émetteur</a>
                  )}
                  <a href="/app/alertes" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mes messages</a>
                  <a href="/app/solde" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-surface">Mon solde</a>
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
        className={`mx-auto grid gap-5 px-3 pb-28 pt-4 sm:px-4 lg:pb-10 ${sidebar ? "xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-0 xl:p-0" : "lg:grid-cols-[240px_minmax(0,1fr)]"} ${
          sidebar || singleColumn ? "" : "xl:max-w-none xl:grid-cols-[minmax(240px,1fr)_minmax(0,680px)_minmax(280px,1fr)] xl:gap-6"
        }`}
      >
        {!sidebar && <nav aria-label="Raccourcis" className="hidden lg:block">
          {/* top/hauteur alignés sur la marge propre à la carte d'accueil de la 2e colonne (mt-4 de HERO_SECTION,
              voir HeroParts.tsx) : sans ce +16px, le 1er lien démarrait plus haut que la carte (05/10/2026,
              demande de Kevin). Même ajustement sur la colonne de droite, plus bas. */}
          <div className="sticky top-[88px] flex h-[calc(100vh-104px)] flex-col xl:w-[260px]">
            {/* Regroupée en familles (10/10/2026, demande de Kevin après « que penses-tu des onglets de la 1ère
                colonne ? ») : un filet discret (même style que celui qui sépare déjà la carte-compte plus bas)
                sépare chaque groupe de `navGroups` sans ajouter de bruit visuel. */}
            <div className="space-y-4">
              {navGroups.map((group, i) => (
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
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-darker text-sm font-bold text-[#ffffff] dark:bg-[#3a4d3f]">
                {sidebarAvatar("h-10 w-10")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-ink">
                  {me.plan === "entreprise" && me.companyName ? me.companyName : (me.firstName ?? "Mon profil")}
                </span>
                {me.plan === "entreprise" && me.companyName && me.firstName && (
                  <span className="block truncate text-xs text-ink-soft">
                    {me.firstName} · {planName(me.plan)}
                  </span>
                )}
              </span>
            </a>
          </div>
        </nav>}

        {sidebar ? (
          <main className="min-w-0 xl:px-6 xl:pb-10 xl:pt-4">
            <div className="mx-auto max-w-[720px]">{children}</div>
          </main>
        ) : (
          <main className="min-w-0">{children}</main>
        )}

        {sidebar && right && (
          <aside className="hidden border-l border-line bg-surface xl:block" aria-label="À faire et populaires">
            <div className="sticky top-0 h-screen space-y-7 overflow-y-auto px-5 py-8">{right}</div>
          </aside>
        )}
        {!sidebar && !singleColumn && (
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
                  <span className={`flex h-8 w-12 items-center justify-center rounded-full ${active ? "bg-lime/20 text-lime-deep" : ""}`}>
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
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
