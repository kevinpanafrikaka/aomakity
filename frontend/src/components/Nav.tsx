import { useState } from "react";
import { Menu, X } from "lucide-react";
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

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <span className="font-head text-2xl font-bold tracking-tight text-ink">
          AOMakity<span className="text-lime">.</span>
        </span>

        <div className="hidden items-center gap-8 md:flex">
          <nav className="flex items-center gap-8 text-[15px] font-semibold text-ink-soft">
            {LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className={`border-b-2 pb-1 transition-colors hover:text-ink ${
                  active === link.href.slice(1) ? "border-lime text-ink" : "border-transparent"
                }`}
              >
                {link.label}
              </a>
            ))}
          </nav>
          <Button href={signedIn ? "/app" : "/inscription"}>{signedIn ? "Ouvrir mon espace" : "Essayer gratuitement"}</Button>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="cursor-pointer text-ink md:hidden"
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
        >
          {open ? <X size={26} /> : <Menu size={26} />}
        </button>
      </div>

      {open && (
        <div className="border-t border-line bg-white px-6 py-6 md:hidden">
          <nav className="flex flex-col gap-5 text-[15px] font-semibold text-ink-soft">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setOpen(false)} className="hover:text-ink">
                {link.label}
              </a>
            ))}
          </nav>
          <Button href={signedIn ? "/app" : "/inscription"} className="mt-6 w-full">
            {signedIn ? "Ouvrir mon espace" : "Essayer gratuitement"}
          </Button>
        </div>
      )}
    </header>
  );
}
