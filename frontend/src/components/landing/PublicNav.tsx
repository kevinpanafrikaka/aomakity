import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { useSignedIn } from "../../hooks/useSignedIn";
import { appHref, siteHref } from "../../lib/urls";

// Barre du haut du site public (plan validé par Kevin le 25/12/2026 ; « À propos » en premier, demande de Kevin) : 4 liens + « Se connecter » + « Créer un compte ».
// « Publier un AO » plutôt que « Émetteurs » : ce mot désigne déjà l'annuaire des organismes dans AOM World.
export const PUBLIC_LINKS = [
  { href: siteHref("/a-propos"), label: "À propos" },
  { href: siteHref("/appels-d-offres"), label: "Appels d'offres" },
  { href: siteHref("/publier"), label: "Publier un AO" },
  { href: siteHref("/tarifs"), label: "Tarifs" },
];

export default function PublicNav() {
  const signedIn = useSignedIn();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [open]);

  const current = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-4 px-5 sm:px-6 lg:px-10 2xl:px-14">
        <a href={siteHref("/")} aria-label="AOMakity, accueil" className="shrink-0">
          <img src="/brand/logo-sombre.png" alt="AOMakity" width={150} height={30} className="h-7 w-auto" />
        </a>

        <nav aria-label="Navigation principale" className="hidden items-center gap-7 text-[15px] font-semibold text-ink-soft lg:flex">
          {PUBLIC_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={current(link.href) ? "page" : undefined}
              className={`border-b-2 py-1 hover:text-ink ${current(link.href) ? "border-lime text-ink" : "border-transparent"}`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {signedIn ? (
            <a href={appHref("/app")} className="rounded bg-lime px-5 py-2.5 text-[15px] font-semibold text-ink hover:bg-lime-2">
              Ouvrir mon espace
            </a>
          ) : (
            <>
              <a href={appHref("/inscription")} className="rounded px-4 py-2.5 text-[15px] font-semibold text-ink hover:bg-surface">
                Se connecter
              </a>
              <a href={appHref("/inscription")} className="rounded bg-ink px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-dark">
                Créer un compte
              </a>
            </>
          )}
        </div>

        <button
          type="button"
          ref={menuButton}
          onClick={() => setOpen((v) => !v)}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded border border-line text-ink hover:bg-surface lg:hidden"
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
          aria-expanded={open}
          aria-controls="public-mobile-menu"
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {open && (
        <div id="public-mobile-menu" className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-line bg-white px-5 py-4 shadow-lg lg:hidden">
          <nav aria-label="Navigation mobile" className="flex flex-col text-base font-semibold text-ink-soft">
            {PUBLIC_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                aria-current={current(link.href) ? "page" : undefined}
                className="rounded px-3 py-3.5 hover:bg-surface hover:text-ink"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 grid gap-2 border-t border-line pt-4">
            {signedIn ? (
              <a href={appHref("/app")} className="rounded bg-lime px-5 py-3.5 text-center font-semibold text-ink">
                Ouvrir mon espace
              </a>
            ) : (
              <>
                <a href={appHref("/inscription")} className="rounded bg-ink px-5 py-3.5 text-center font-semibold text-white">
                  Créer un compte
                </a>
                <a href={appHref("/inscription")} className="rounded border border-line px-5 py-3.5 text-center font-semibold text-ink">
                  Se connecter
                </a>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
