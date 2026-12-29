import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Bell, Building2, ChevronsUpDown, FileText, Home, LogOut, Moon, PanelLeft, Plus, Search, ShieldAlert, ShieldCheck, Sun, X } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Amount, Coin } from "../components/aom/Aom";
import { logoutUser, type MyProfile } from "../lib/api";
import type { IssuerTender } from "../lib/issuer";
import { getInitialTheme, storeTheme, type ThemeMode } from "../lib/theme";
import { tenderHref } from "./ui";

// Cadre de l'espace émetteur. Ordinateur (29/12/2026, demande de Kevin : organisation de l'écran de Claude) : tout est
// dans le menu de gauche, repliable (publier, recherche, pages, AO récents, compte en bas), sans barre du haut.
// Téléphone (inchangé, à revoir ensuite) : barre du haut et menu en bas.
export type IssuerSection = "accueil" | "publications" | "solde" | "organisation" | "notifications";

const NAV: { key: IssuerSection; label: string; short: string; to: string; Icon?: typeof Home }[] = [
  { key: "accueil", label: "Accueil", short: "Accueil", to: "/app/emetteur", Icon: Home },
  { key: "publications", label: "Publications", short: "Publications", to: "/app/emetteur/publications", Icon: FileText },
  { key: "solde", label: "Solde", short: "Solde", to: "/app/emetteur/solde" }, // la pièce AOM, jamais une icône générique
  { key: "organisation", label: "Organisation", short: "Organisation", to: "/app/emetteur/organisation", Icon: Building2 },
];

const ICON_BUTTON = "relative inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface";
const MENU_ITEM = "flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-3 text-left text-sm font-semibold text-ink hover:bg-surface";

const COLLAPSED_KEY = "makony:issuer-menu";
const ROW = "flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-[15px]";
const rowTone = (on: boolean) => (on ? "bg-ink/8 font-bold text-ink" : "font-medium text-ink hover:bg-ink/5");

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function CompanyMark({ me }: { me: MyProfile }) {
  if (me.companyLogoUrl) return <img src={me.companyLogoUrl} alt="" className="h-10 w-10 rounded-full border border-line bg-[#ffffff] object-cover" />;
  const initials = (me.companyName ?? me.firstName ?? "?")
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase();
  return <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#16211a] text-xs font-bold text-[#ffffff]">{initials}</span>;
}

export default function IssuerLayout({
  me,
  section,
  title,
  unread,
  balance,
  verified,
  tenders,
  query,
  onQuery,
  children,
}: {
  me: MyProfile;
  section: IssuerSection;
  title: string;
  unread: number;
  balance: number | null;
  verified: boolean;
  tenders: IssuerTender[];
  query: string;
  onQuery: (value: string) => void;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const sideSearch = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !(event.target as Element).closest("[data-account]")) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);

  // La recherche ne concerne que les publications et les notifications : ailleurs, elle se referme.
  useEffect(() => {
    if (section === "publications" || section === "notifications") return;
    onQuery("");
    setSearchOpen(false);
  }, [section, onQuery]);

  // Pages qui portent déjà leur titre : accueil, notifications, formulaire et fiche d'un AO.
  const ownTitle = section === "accueil" || section === "notifications" || /\/(publier|publications\/.+)/.test(pathname);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    storeTheme(next);
    setTheme(next);
  }

  function toggleMenu(next: boolean) {
    setCollapsed(next);
    setMenuOpen(false);
    try {
      localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
    } catch {
      // Navigation privée : le choix vaut pour cette visite.
    }
  }

  function search(value: string) {
    onQuery(value);
    if (section !== "notifications" && section !== "publications") navigate("/app/emetteur/publications");
  }

  function closeSearch() {
    setSearchOpen(false);
    onQuery("");
  }

  async function logout() {
    await logoutUser().catch(() => undefined);
    navigate("/inscription", { replace: true });
  }

  // Les pages partagées avec l'espace soumissionnaire (solde, organisation) ont des liens ordinaires : ceux qui restent
  // dans l'espace émetteur s'ouvrent sans recharger.
  function onClick(event: MouseEvent) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest("a");
    const href = link?.getAttribute("href");
    if (!href || link?.target === "_blank") return;
    const path = href.replace(/^\/app\/(solde|organisation)(?=$|[?#])/, "/app/emetteur/$1");
    if (!/^\/app\/emetteur(\/|$|[?#])/.test(path)) return;
    event.preventDefault();
    navigate(path);
  }

  const accountMenu = (
    <>
      <p className="truncate px-3 py-2 text-sm font-bold text-ink">{me.companyName ?? me.firstName}</p>
      <a href="/app/profil" className={MENU_ITEM}>
        Mon profil
      </a>
      {/* « ?vue=offres » : sans paramètre, /app ramène un émetteur dans son espace. */}
      <a href="/app?vue=offres" className={MENU_ITEM}>
        Voir les appels d'offres
      </a>
      <button type="button" role="switch" aria-checked={theme === "dark"} onClick={toggleTheme} className={MENU_ITEM}>
        {theme === "dark" ? <Moon className="h-4 w-4 text-lime" aria-hidden="true" /> : <Sun className="h-4 w-4 text-lime" aria-hidden="true" />} Mode sombre
      </button>
      <button type="button" onClick={logout} className={MENU_ITEM}>
        <LogOut className="h-4 w-4" aria-hidden="true" /> Se déconnecter
      </button>
    </>
  );

  return (
    <div className={`min-h-screen bg-surface lg:bg-white ${collapsed ? "lg:pl-16" : "lg:pl-64"} ${theme === "dark" ? "dark" : ""}`} onClick={onClick}>
      <aside className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-surface px-3 pb-3 lg:flex ${collapsed ? "w-16" : "w-64"}`}>
        <div className={`flex h-16 shrink-0 items-center ${collapsed ? "justify-center" : "justify-between pl-2.5"}`}>
          {!collapsed && <img src={theme === "dark" ? "/brand/logo-blanc.png" : "/brand/logo-sombre.png"} alt="AOMakity" className="h-6 w-auto select-none" />}
          <button type="button" onClick={() => toggleMenu(!collapsed)} aria-expanded={!collapsed} aria-label={collapsed ? "Ouvrir le menu" : "Replier le menu"} title={collapsed ? "Ouvrir le menu" : "Replier le menu"} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-ink-soft hover:bg-ink/5 hover:text-ink">
            <PanelLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <Link to="/app/emetteur/publier" title={collapsed ? "Publier un AO" : undefined} aria-label="Publier un AO" className={`${ROW} bg-lime font-bold text-[#16211a] hover:bg-lime-2`}>
          <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
          {!collapsed && "Publier un AO"}
        </Link>

        {collapsed ? (
          <button
            type="button"
            title="Rechercher"
            aria-label="Rechercher"
            onClick={() => {
              toggleMenu(false);
              requestAnimationFrame(() => sideSearch.current?.focus());
            }}
            className={`${ROW} mt-1 cursor-pointer ${rowTone(false)}`}
          >
            <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <label className={`${ROW} mt-1 cursor-text ${rowTone(false)} focus-within:bg-white focus-within:ring-2 focus-within:ring-lime`}>
            <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
            <input
              ref={sideSearch}
              type="search"
              value={query}
              aria-label={section === "notifications" ? "Rechercher une notification" : "Rechercher un appel d'offres"}
              placeholder="Rechercher"
              onChange={(event) => search(event.target.value)}
              onKeyDown={(event) => event.key === "Escape" && onQuery("")}
              className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink"
            />
          </label>
        )}

        <nav aria-label="Espace émetteur" className="mt-1 space-y-1">
          {NAV.map(({ key, label, to, Icon }) => (
            <Link key={key} to={to} title={collapsed ? label : undefined} aria-label={label} aria-current={key === section ? "page" : undefined} className={`${ROW} ${rowTone(key === section)}`}>
              {Icon ? <Icon className="h-5 w-5 shrink-0" aria-hidden="true" /> : <Coin size={20} />}
              {!collapsed && label}
              {!collapsed && key === "solde" && balance !== null && <Amount value={balance} coin={16} className="ml-auto text-sm font-bold" />}
            </Link>
          ))}
          <Link to="/app/emetteur/notifications" title={collapsed ? "Notifications" : undefined} aria-label={unread ? `Notifications, ${unread} non lues` : "Notifications"} aria-current={section === "notifications" ? "page" : undefined} className={`${ROW} relative ${rowTone(section === "notifications")}`}>
            <Bell className="h-5 w-5 shrink-0" aria-hidden="true" />
            {!collapsed && "Notifications"}
            {unread > 0 && (
              <span className={collapsed ? "absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-lime" : "ml-auto min-w-5 rounded-full bg-lime px-1.5 text-center text-xs font-bold leading-5 text-[#16211a]"}>{!collapsed && (unread > 99 ? "99+" : unread)}</span>
            )}
          </Link>
        </nav>

        {!collapsed && tenders.length > 0 && (
          <div className="mt-6 min-h-0 flex-1 overflow-y-auto">
            <p className="px-2.5 pb-1 text-[13px] font-semibold text-ink-soft">Récents</p>
            {tenders.slice(0, 8).map((tender) => (
              <Link key={tender.id} to={tenderHref(tender)} title={tender.title} className={`${ROW} ${rowTone(false)}`}>
                <span className="truncate">{tender.title}</span>
              </Link>
            ))}
          </div>
        )}

        <div data-account className="relative mt-auto border-t border-line pt-2">
          <button type="button" aria-label="Mon compte" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg py-1.5 text-left hover:bg-ink/5 ${collapsed ? "justify-center" : "px-1.5"}`}>
            <span className="shrink-0">
              <CompanyMark me={me} />
            </span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold leading-tight text-ink">{me.companyName ?? me.firstName}</span>
                  <span className={`mt-0.5 flex items-center gap-1 text-[13px] ${verified ? "font-semibold text-lime-deep" : "text-ink-soft"}`}>
                    {verified ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />}
                    {verified ? "Vérifiée" : "Non vérifiée"}
                  </span>
                </span>
                <ChevronsUpDown className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" />
              </>
            )}
          </button>
          {menuOpen && <div className="absolute bottom-full left-0 mb-2 w-60 rounded-xl border border-line bg-white p-2 shadow-lg">{accountMenu}</div>}
        </div>
      </aside>

      <header className="sticky top-0 z-40 border-b border-line bg-white lg:hidden">
        <div className="flex h-16 items-center gap-1 px-4 sm:px-6">
          {searchOpen ? (
            <label className="relative flex-1">
              <span className="sr-only">Rechercher</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
              <input
                autoFocus
                type="search"
                value={query}
                placeholder={section === "notifications" ? "Une notification…" : "Un appel d'offres…"}
                onChange={(event) => search(event.target.value)}
                onKeyDown={(event) => event.key === "Escape" && closeSearch()}
                className="h-11 w-full rounded-lg bg-surface pl-10 pr-3 text-[15px] text-ink"
              />
            </label>
          ) : (
            <h1 className="min-w-0 flex-1 truncate font-head text-[22px] font-bold text-ink">{title}</h1>
          )}
          <button type="button" className={ICON_BUTTON} aria-label={searchOpen ? "Fermer la recherche" : "Rechercher"} onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}>
            {searchOpen ? <X className="h-[22px] w-[22px]" aria-hidden="true" /> : <Search className="h-[22px] w-[22px]" aria-hidden="true" />}
          </button>
          <Link to="/app/emetteur/notifications" className={ICON_BUTTON} aria-label={unread ? `Notifications, ${unread} non lues` : "Notifications"}>
            <Bell className="h-[22px] w-[22px]" aria-hidden="true" />
            {unread > 0 && (
              <span className="absolute right-0.5 top-0.5 min-w-5 rounded-full border-2 border-white bg-lime px-1 text-center text-[10px] font-bold leading-4 text-[#16211a]">{unread > 99 ? "99+" : unread}</span>
            )}
          </Link>
          {balance !== null && (
            <Link to="/app/emetteur/solde" aria-label="Mon solde" className="mx-2 hidden rounded-full border border-line px-3 py-1.5 hover:bg-surface sm:block">
              <Amount value={balance} coin={26} className="text-[17px] font-bold text-ink" />
            </Link>
          )}
          <div data-account className="relative ml-1">
            <button type="button" aria-label="Mon compte" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className="block cursor-pointer rounded-full">
              <CompanyMark me={me} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-12 w-64 rounded-xl border border-line bg-white p-2 shadow-lg">
                {accountMenu}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1160px] px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
        {ownTitle || <h1 className="mb-6 hidden font-head text-[28px] font-bold text-ink lg:block">{title}</h1>}
        {children}</main>

      <nav aria-label="Espace émetteur" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line bg-white pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 text-center text-[11px] font-semibold lg:hidden">
        {NAV.map(({ key, short, to, Icon }) => (
          <Link key={key} to={to} aria-current={key === section ? "page" : undefined} className={`flex min-h-11 flex-col items-center justify-center gap-1 ${key === section ? "text-lime-deep" : "text-ink-soft"}`}>
            {Icon ? <Icon className="h-5 w-5" aria-hidden="true" /> : <Coin size={20} />}
            {short}
          </Link>
        ))}
      </nav>
    </div>
  );
}
