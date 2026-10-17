// lucide-react ne fournit pas de logos de marques (Facebook/LinkedIn) — SVG inline à la place
// d'une dépendance supplémentaire (ex: react-icons).
function FacebookIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.5 21v-7.5h2.5l.5-3h-3V8.5c0-.9.25-1.5 1.5-1.5H16.5V4.3c-.3-.04-1.15-.13-2.2-.13-2.2 0-3.7 1.35-3.7 3.8v2.1H8v3h2.6V21h2.9Z" />
    </svg>
  );
}

function LinkedinIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6.94 8.5H4.06V19.5H6.94V8.5ZM5.5 4C4.5 4 3.75 4.75 3.75 5.7C3.75 6.63 4.5 7.4 5.48 7.4H5.5C6.52 7.4 7.25 6.63 7.25 5.7C7.23 4.75 6.52 4 5.5 4ZM19.5 13.35C19.5 10.45 17.96 9.1 15.91 9.1C14.26 9.1 13.52 10 13.11 10.63V9.35H10.22C10.26 10.26 10.22 19.5 10.22 19.5H13.11V13.9C13.11 13.6 13.13 13.3 13.22 13.09C13.46 12.5 14 11.89 14.9 11.89C16.09 11.89 16.61 12.79 16.61 14.11V19.5H19.5V13.35Z" />
    </svg>
  );
}

// Liens Facebook/LinkedIn en attente des vraies URLs (Kevin doit les fournir) — placeholders
// "#" à remplacer dès qu'il les communique.
export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-white/10 bg-darker">
      <div className="mx-auto max-w-[1600px] px-6 lg:px-10 2xl:px-14 py-16">
        <div className="grid gap-10 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <span className="font-head text-2xl font-bold text-white">
              AOMakity<span className="text-lime">.</span>
            </span>
            <p className="mt-4 max-w-sm text-sm text-white/60">
              AOMakity centralise les appels d'offres publics et privés en Guinée et t'alerte dès
              qu'une opportunité correspond à ton activité.
            </p>
            <div className="mt-6 flex gap-4">
              <a href="#" aria-label="Facebook" className="text-white/60 transition hover:text-white">
                <FacebookIcon />
              </a>
              <a href="#" aria-label="LinkedIn" className="text-white/60 transition hover:text-white">
                <LinkedinIcon />
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-white">Produit</h3>
            <ul className="mt-4 space-y-3 text-sm text-white/60">
              <li>
                <a href="#comment-ca-marche" className="transition hover:text-white">
                  Comment ça marche
                </a>
              </li>
              <li>
                <a href="#secteurs" className="transition hover:text-white">
                  Secteurs
                </a>
              </li>
              <li>
                <a href="#tarifs" className="transition hover:text-white">
                  Tarifs
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-white">Contact</h3>
            <ul className="mt-4 space-y-3 text-sm text-white/60">
              <li>
                <a href="mailto:kevinkandet05@gmail.com" className="transition hover:text-white">
                  kevinkandet05@gmail.com
                </a>
              </li>
              <li>
                <a href="tel:+224629536227" className="transition hover:text-white">
                  +224 629 536 227
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-sm text-white/60 md:flex-row md:items-center md:justify-between">
          <span>© {year} AOMakity</span>
          <div className="flex gap-6">
            <a href="/mentions-legales" className="transition hover:text-white">
              Mentions légales
            </a>
            <a href="/conditions" className="transition hover:text-white">
              Conditions d'utilisation
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
