import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, Bookmark, House, LogOut, Rss, Search, User, Users, X, Sparkles } from "lucide-react";
import type { MyProfile } from "../../lib/api";

export type Tab = "pour-toi" | "tous" | "mes-sources" | "enregistres";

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
  children,
}: {
  me: MyProfile;
  tab: Tab;
  onTab: (tab: Tab) => void;
  search: string;
  onSearch: (value: string) => void;
  onLogout: () => void;
  right: ReactNode;
  children: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menuOpen]);

  function focusSearch() {
    window.scrollTo({ top: 0, behavior: "smooth" });
    inputRef.current?.focus();
  }

  const shortcuts: Array<{ tab: Tab; label: string; Icon: typeof House }> = [
    { tab: "pour-toi", label: "Pour toi", Icon: House },
    { tab: "tous", label: "Tous les appels d'offres", Icon: Search },
    { tab: "mes-sources", label: "Mes sources", Icon: Rss },
    { tab: "enregistres", label: "Enregistrés", Icon: Bookmark },
  ];
  const initial = (me.firstName ?? "?").slice(0, 1).toUpperCase();

  return (
    <div className="min-h-screen bg-[#f0f3ee]">
      <header className="sticky top-0 z-40 border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-3 px-4">
          <a href="/" className="font-head text-xl font-bold tracking-tight text-ink sm:text-2xl">
            AOMakity<span className="text-lime">.</span>
          </a>
          <label className="relative ml-auto flex-1 sm:ml-4 sm:max-w-md">
            <span className="sr-only">Rechercher un appel d'offres</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              placeholder="Rechercher"
              className="h-10 w-full rounded-full bg-[#f0f3ee] pl-9 pr-9 text-[15px] text-ink placeholder:text-ink-soft focus:outline-2 focus:outline-lime"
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
          <div className="relative">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setMenuOpen((open) => !open);
              }}
              aria-label="Menu du compte"
              aria-expanded={menuOpen}
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-darker font-bold text-white"
            >
              {initial}
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-12 w-56 rounded-xl border border-line bg-white p-1.5 shadow-lg">
                <a href="/profil" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-[#f0f3ee]">Mon profil</a>
                <a href="/alertes" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-[#f0f3ee]">Mes alertes</a>
                <a href="/compte" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-[#f0f3ee]">Mon abonnement</a>
                <a href="/sources" className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink hover:bg-[#f0f3ee]">Toutes les sources</a>
                <button type="button" onClick={onLogout} className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-3 text-sm font-semibold text-ink hover:bg-[#f0f3ee]">
                  <LogOut className="h-4 w-4" aria-hidden="true" /> Se déconnecter
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1240px] gap-5 px-3 pb-28 pt-4 sm:px-4 lg:grid-cols-[220px_minmax(0,1fr)] lg:pb-10 xl:grid-cols-[220px_minmax(0,680px)_320px] xl:justify-center">
        <nav aria-label="Raccourcis" className="hidden lg:block">
          <ul className="sticky top-[72px] space-y-1">
            {shortcuts.map(({ tab: value, label, Icon }) => (
              <li key={value}>
                <button
                  type="button"
                  onClick={() => onTab(value)}
                  aria-current={tab === value ? "page" : undefined}
                  className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-[15px] font-semibold ${
                    tab === value ? "bg-white text-ink shadow-sm" : "text-ink-soft hover:bg-white/70 hover:text-ink"
                  }`}
                >
                  <Icon className="h-5 w-5 text-lime" aria-hidden="true" />
                  {label}
                </button>
              </li>
            ))}
            <li className="pt-2">
              <a href="/sources" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold text-ink-soft hover:bg-white/70 hover:text-ink">
                <Users className="h-5 w-5 text-lime" aria-hidden="true" /> Toutes les sources
              </a>
            </li>
            <li>
              <a href="/alertes" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold text-ink-soft hover:bg-white/70 hover:text-ink">
                <Bell className="h-5 w-5 text-lime" aria-hidden="true" /> Mes alertes
              </a>
            </li>
            <li>
              <a href="/compte" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-semibold text-ink-soft hover:bg-white/70 hover:text-ink">
                <Sparkles className="h-5 w-5 text-lime" aria-hidden="true" /> Mon abonnement
              </a>
            </li>
          </ul>
        </nav>

        <main className="min-w-0">{children}</main>

        <aside className="hidden xl:block" aria-label="Suggestions">
          <div className="sticky top-[72px] space-y-4">{right}</div>
        </aside>
      </div>

      <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white lg:hidden">
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {[
            { label: "Accueil", Icon: House, active: tab === "pour-toi" || tab === "tous", onClick: () => { onTab("pour-toi"); window.scrollTo({ top: 0, behavior: "smooth" }); } },
            { label: "Recherche", Icon: Search, active: false, onClick: focusSearch },
            { label: "Enregistrés", Icon: Bookmark, active: tab === "enregistres", onClick: () => onTab("enregistres") },
            { label: "Sources", Icon: Rss, active: tab === "mes-sources", onClick: () => onTab("mes-sources") },
          ].map(({ label, Icon, active, onClick }) => (
            <li key={label}>
              <button
                type="button"
                onClick={onClick}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 w-full cursor-pointer flex-col items-center justify-center gap-1 text-[11px] font-semibold ${active ? "text-ink" : "text-ink-soft"}`}
              >
                <Icon className={`h-6 w-6 ${active ? "text-lime" : ""}`} aria-hidden="true" />
                {label}
              </button>
            </li>
          ))}
          <li>
            <a href="/compte" className="flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold text-ink-soft">
              <User className="h-6 w-6" aria-hidden="true" />
              Moi
            </a>
          </li>
        </ul>
      </nav>
    </div>
  );
}
