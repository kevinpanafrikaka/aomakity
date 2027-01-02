import { useEffect, useRef, useState } from "react";
import { LogOut, Moon, PanelLeft, Search, Sun, X } from "lucide-react";
import CompanyBadge from "../CompanyBadge";
import { Amount } from "../aom/Aom";
import { BellIcon } from "../icons/MenuImages";
import { COMPANY_SAVED, fetchOrganisation, fetchWallet, type MyProfile } from "../../lib/api";
import type { ThemeMode } from "../../lib/theme";
import { adminHref } from "../../lib/urls";
import type { NavItem } from "./Shell";

// Menu de gauche de l'espace soumissionnaire sur ordinateur (02/01/2027, demande de Kevin : même concept que l'espace
// émetteur, voir emetteur/IssuerLayout.tsx). Tout y est : recherche, pages, solde, notifications, compte en bas.
const ROW = "flex h-10 w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 text-left text-[15px]";
const rowTone = (on: boolean) => (on ? "bg-ink/8 font-bold text-ink" : "font-medium text-ink hover:bg-ink/5");
const MENU_ITEM = "flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-3 text-left text-sm font-semibold text-ink hover:bg-surface";

export default function BidderSidebar({
  me,
  groups,
  collapsed,
  onCollapse,
  search,
  onSearch,
  placeholder,
  notifications,
  onLogout,
  theme,
  onTheme,
}: {
  me: MyProfile;
  groups: NavItem[][];
  collapsed: boolean;
  onCollapse: (next: boolean) => void;
  search: string;
  onSearch: (value: string) => void;
  placeholder: string;
  notifications: { badge: number; active: boolean; onClick: () => void };
  onLogout: () => void;
  theme: ThemeMode;
  onTheme: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [verified, setVerified] = useState<boolean | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusSearch = useRef(false);
  const onSolde = groups.flat().some((item) => item.key === "solde" && item.active);

  // Relu en entrant et en sortant de « Mon solde » : un achat ou un forfait a pu le changer.
  useEffect(() => {
    fetchWallet()
      .then((wallet) => setBalance(wallet.balance))
      .catch(() => undefined);
  }, [onSolde]);

  useEffect(() => {
    const load = () =>
      fetchOrganisation()
        .then(({ verification }) => setVerified(verification.verified))
        .catch(() => undefined);
    void load();
    window.addEventListener(COMPANY_SAVED, load);
    return () => window.removeEventListener(COMPANY_SAVED, load);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !(event.target as Element).closest("[data-bidder-account]")) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);

  // Menu replié : la loupe le rouvre et place le curseur dans la recherche.
  useEffect(() => {
    if (collapsed || !focusSearch.current) return;
    focusSearch.current = false;
    inputRef.current?.focus();
  }, [collapsed]);

  const name = me.companyName ?? me.firstName ?? "Mon compte";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase();
  const toggleLabel = collapsed ? "Ouvrir le menu" : "Replier le menu";

  return (
    <aside className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-surface px-3 pb-3 lg:flex ${collapsed ? "w-16" : "w-64"}`}>
      <div className={`flex h-16 shrink-0 items-center ${collapsed ? "justify-center" : "justify-between pl-2.5"}`}>
        {!collapsed && <img src={theme === "dark" ? "/brand/logo-blanc.png" : "/brand/logo-sombre.png"} alt="AOMakity" className="h-6 w-auto select-none" />}
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            onCollapse(!collapsed);
          }}
          aria-expanded={!collapsed}
          aria-label={toggleLabel}
          title={toggleLabel}
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-ink-soft hover:bg-ink/5 hover:text-ink"
        >
          <PanelLeft className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {collapsed ? (
        <button
          type="button"
          aria-label="Rechercher"
          title="Rechercher"
          onClick={() => {
            focusSearch.current = true;
            onCollapse(false);
          }}
          className={`${ROW} relative shrink-0 ${rowTone(false)}`}
        >
          <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
          {search && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-lime" aria-hidden="true" />}
        </button>
      ) : (
        <label className="relative block shrink-0">
          <span className="sr-only">{placeholder}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={placeholder}
            className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-9 text-[15px] text-ink placeholder:text-ink-soft focus:border-lime focus:outline-2 focus:outline-lime [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <button type="button" onClick={() => onSearch("")} aria-label="Effacer la recherche" className="absolute right-1 top-1 flex h-8 w-8 cursor-pointer items-center justify-center text-ink-soft hover:text-ink">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </label>
      )}

      <nav aria-label="Espace soumissionnaire" className="mt-3 min-h-0 flex-1 overflow-y-auto">
        {groups.map((group, index) => (
          <ul key={index} className={`space-y-0.5 ${index > 0 ? "mt-2.5 border-t border-line pt-2.5" : ""}`}>
            {group.map(({ key, label, Icon, active, onClick }) => (
              <li key={key}>
                <button type="button" onClick={onClick} title={collapsed ? label : undefined} aria-label={label} aria-current={active ? "page" : undefined} className={`${ROW} ${rowTone(active)}`}>
                  <Icon className="h-5 w-5 shrink-0 text-lime" aria-hidden="true" />
                  {!collapsed && label}
                  {!collapsed && key === "solde" && balance !== null && <Amount value={balance} coin={16} className="ml-auto text-sm font-bold" />}
                </button>
              </li>
            ))}
            {index === groups.length - 1 && (
              <li>
                <button
                  type="button"
                  onClick={notifications.onClick}
                  title={collapsed ? "Notifications" : undefined}
                  aria-label={notifications.badge ? `Notifications, ${notifications.badge} non lues` : "Notifications"}
                  aria-current={notifications.active ? "page" : undefined}
                  className={`${ROW} relative ${rowTone(notifications.active)}`}
                >
                  <BellIcon className="h-5 w-5 shrink-0" />
                  {!collapsed && "Notifications"}
                  {notifications.badge > 0 && (
                    <span className={collapsed ? "absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-lime" : "ml-auto min-w-5 rounded-full bg-lime px-1.5 text-center text-xs font-bold leading-5 text-[#16211a]"}>
                      {!collapsed && (notifications.badge > 99 ? "99+" : notifications.badge)}
                    </span>
                  )}
                </button>
              </li>
            )}
          </ul>
        ))}
      </nav>

      <div data-bidder-account className="relative mt-2 shrink-0">
        <button type="button" aria-label={`Mon compte, ${name}`} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className={`${ROW} ${rowTone(menuOpen)} ${collapsed ? "justify-center" : ""}`}>
          {me.companyLogoUrl ? (
            <img src={me.companyLogoUrl} alt="" className="h-7 w-7 shrink-0 rounded-full border border-line bg-[#ffffff] object-cover" />
          ) : (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#16211a] text-[10px] font-bold text-[#ffffff]">{initials}</span>
          )}
          {!collapsed && (
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate font-semibold text-ink">{name}</span>
              {verified !== null && <CompanyBadge verified={verified} className="h-[18px] w-[18px]" />}
            </span>
          )}
        </button>
        {menuOpen && (
          <div className="absolute bottom-full left-0 mb-2 w-60 rounded-xl border border-line bg-white p-2 shadow-lg">
            <p className="truncate px-3 py-2 text-sm font-bold text-ink">{name}</p>
            <a href="/app/profil" onClick={() => setMenuOpen(false)} className={MENU_ITEM}>
              Mon profil
            </a>
            {me.isAdmin && (
              <a href={adminHref("/admin")} className={MENU_ITEM}>
                Passer en mode admin
              </a>
            )}
            <button type="button" role="switch" aria-checked={theme === "dark"} onClick={onTheme} className={MENU_ITEM}>
              {theme === "dark" ? <Moon className="h-4 w-4 text-lime" aria-hidden="true" /> : <Sun className="h-4 w-4 text-lime" aria-hidden="true" />} Mode sombre
            </button>
            <button type="button" onClick={onLogout} className={MENU_ITEM}>
              <LogOut className="h-4 w-4" aria-hidden="true" /> Se déconnecter
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
