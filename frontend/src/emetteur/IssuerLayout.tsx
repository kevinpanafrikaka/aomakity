import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Bell, Building2, FileText, Home, LogOut, Moon, Search, Sun, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Amount, Coin } from "../components/aom/Aom";
import { logoutUser, type MyProfile } from "../lib/api";
import { getInitialTheme, storeTheme, type ThemeMode } from "../lib/theme";

// Cadre de l'espace émetteur (maquette validée le 28/12/2026) : menu à gauche, puis pour chaque page une barre du haut
// (nom de la page, recherche, notifications, solde, profil) et le corps. Sur téléphone, le menu passe en bas et le solde
// disparaît de la barre.
export type IssuerSection = "accueil" | "publications" | "solde" | "organisation" | "notifications";

const NAV: { key: IssuerSection; label: string; short: string; to: string; Icon?: typeof Home }[] = [
  { key: "accueil", label: "Accueil", short: "Accueil", to: "/app/emetteur", Icon: Home },
  { key: "publications", label: "Mes publications", short: "Publications", to: "/app/emetteur/publications", Icon: FileText },
  { key: "solde", label: "Solde", short: "Solde", to: "/app/emetteur/solde" }, // la pièce AOM, jamais une icône générique
  { key: "organisation", label: "Organisation", short: "Organisation", to: "/app/emetteur/organisation", Icon: Building2 },
];

const ICON_BUTTON = "relative inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface";
const MENU_ITEM = "flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-3 text-left text-sm font-semibold text-ink hover:bg-surface";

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
  query,
  onQuery,
  children,
}: {
  me: MyProfile;
  section: IssuerSection;
  title: string;
  unread: number;
  balance: number | null;
  query: string;
  onQuery: (value: string) => void;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !menu.current?.contains(event.target as Node)) setMenuOpen(false);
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

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    storeTheme(next);
    setTheme(next);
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

  return (
    <div className={`min-h-screen bg-surface lg:pl-60 ${theme === "dark" ? "dark" : ""}`} onClick={onClick}>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-[#16211a] px-4 text-[#ffffff] lg:flex">
        <div className="flex h-[72px] items-center">
          <img src="/brand/logo-blanc.png" alt="AOMakity" className="ml-2 h-8 w-auto select-none" />
        </div>
        <nav aria-label="Espace émetteur" className="mt-4 space-y-1">
          {NAV.map(({ key, label, to, Icon }) => (
            <Link
              key={key}
              to={to}
              aria-current={key === section ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-semibold ${key === section ? "bg-[#ffffff]/12 text-[#ffffff]" : "text-[#ffffff]/75 hover:bg-[#ffffff]/6"}`}
            >
              {Icon ? <Icon className={`h-5 w-5 ${key === section ? "text-[#9ccc65]" : ""}`} aria-hidden="true" /> : <Coin size={20} />}
              {label}
            </Link>
          ))}
        </nav>
      </aside>

      <header className="sticky top-0 z-40 border-b border-line bg-white">
        <div className="flex h-16 items-center gap-1 px-4 sm:px-6 lg:h-[72px] lg:px-10">
          {searchOpen ? (
            <label className="relative flex-1">
              <span className="sr-only">Rechercher</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
              <input
                autoFocus
                type="search"
                value={query}
                placeholder={section === "notifications" ? "Une notification…" : "Un appel d'offres…"}
                onChange={(event) => {
                  onQuery(event.target.value);
                  if (section !== "notifications" && section !== "publications") navigate("/app/emetteur/publications");
                }}
                onKeyDown={(event) => event.key === "Escape" && closeSearch()}
                className="h-11 w-full rounded-lg bg-surface pl-10 pr-3 text-[15px] text-ink"
              />
            </label>
          ) : (
            <h1 className="min-w-0 flex-1 truncate font-head text-[22px] font-bold text-ink lg:text-[26px]">{title}</h1>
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
          <div ref={menu} className="relative ml-1">
            <button type="button" aria-label="Mon compte" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className="block cursor-pointer rounded-full">
              <CompanyMark me={me} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-12 w-64 rounded-xl border border-line bg-white p-2 shadow-lg">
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
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1160px] px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">{children}</main>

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
