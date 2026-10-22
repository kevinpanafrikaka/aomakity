import Logo from "./Logo";
import { useEffect, useRef, useState } from "react";
import { Menu } from "lucide-react";
import { X } from "./icons/ControlIcons";
import Button from "./Button";
import { useSignedIn } from "../hooks/useSignedIn";
import { useActiveSection } from "../hooks/useActiveSection";

const LINKS = [
  { href: "#comment-ca-marche", label: "Comment ça marche" },
  { href: "#regions", label: "Nos régions" },
  { href: "#secteurs", label: "Nos secteurs" },
  { href: "#tarifs", label: "Tarifs" },
];

// Référence stable (module-level) pour ne pas relancer l'IntersectionObserver à chaque rendu.
const SECTION_IDS = LINKS.map((link) => link.href.slice(1));

export default function Nav() {
  const signedIn = useSignedIn();
  const [open, setOpen] = useState(false);
  const active = useActiveSection(SECTION_IDS);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 1280px)");
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-[1600px] items-center justify-between gap-4 px-5 sm:px-6 lg:px-10 2xl:px-14 lg:h-20">
        <a href="/" aria-label="AOMakity, accueil" className="inline-flex items-center shrink-0">
            <Logo className="h-7 lg:h-8" />
          </a>

        <div className="hidden items-center gap-6 xl:flex">
          <nav aria-label="Navigation principale" className="flex items-center gap-5 text-sm font-semibold text-ink-soft">
            {LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                aria-current={active === link.href.slice(1) ? "location" : undefined}
                className={`border-b-2 pb-1 transition-colors hover:text-ink ${
                  active === link.href.slice(1) ? "border-lime text-ink" : "border-transparent"
                }`}
              >
                {link.label}
              </a>
            ))}
          </nav>
          {!signedIn && <a href="/inscription" className="border-l border-line py-2 pl-6 text-sm font-semibold text-ink hover:text-lime-deep">Se connecter</a>}
          <Button href={signedIn ? "/app" : "/inscription"}>{signedIn ? "Ouvrir mon espace" : "Essayer gratuitement"}</Button>
        </div>

        <button
          type="button"
          ref={menuButton}
          onClick={() => setOpen((v) => !v)}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded border border-line text-ink hover:bg-surface xl:hidden"
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
          aria-expanded={open}
          aria-controls="landing-mobile-menu"
        >
          {open ? <X size={26} /> : <Menu size={26} />}
        </button>
      </div>

      {open && (
        <div id="landing-mobile-menu" className="absolute inset-x-0 top-full max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-b border-line bg-white px-5 py-5 shadow-lg xl:hidden">
          <nav aria-label="Navigation mobile" className="mx-auto flex max-w-6xl flex-col text-base font-semibold text-ink-soft">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setOpen(false)} aria-current={active === link.href.slice(1) ? "location" : undefined} className="rounded px-3 py-3.5 hover:bg-surface hover:text-ink">
                {link.label}
              </a>
            ))}
          </nav>
          {!signedIn && <a href="/inscription" onClick={() => setOpen(false)} className="mt-2 block px-3 py-3.5 font-semibold text-ink">Se connecter</a>}
          <Button href={signedIn ? "/app" : "/inscription"} onClick={() => setOpen(false)} className="mt-4 w-full">
            {signedIn ? "Ouvrir mon espace" : "Essayer gratuitement"}
          </Button>
        </div>
      )}
    </header>
  );
}
