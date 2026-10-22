import Logo from "./Logo";
// Liens Facebook/LinkedIn retirés le 20/10/2026 : ils pointaient vers « # » en attendant les vraies adresses (à remettre
// quand Kevin les aura, avec les icônes SVG de l'historique Git).
export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-white/10 bg-darker">
      <div className="mx-auto max-w-[1600px] px-6 lg:px-10 2xl:px-14 py-16">
        <div className="grid gap-10 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <span className="inline-flex items-center">
            <Logo tone="clair" className="h-9" />
          </span>
            <p className="mt-4 max-w-sm text-sm text-white/60">
              Les appels d'offres publics et privés de Guinée, au même endroit.
            </p>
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
