import { Mail, MapPin, Phone } from "lucide-react";
import { useSiteSettings } from "../lib/siteSettings";
import { appHref, siteHref } from "../lib/urls";

// Pied de page du site public (refait le 25/12/2026 à la demande de Kevin) : logo officiel, présentation,
// réseaux sociaux, deux colonnes de liens, bloc Contact avec icônes, mention « Tous droits réservés ».
// lucide-react ne fournit pas de logos de marques : SVG intégrés. Réseaux, contact et présentation viennent des
// réglages de l'admin (onglet « Site public ») : un réglage vide masque l'élément.

function FacebookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.5 21v-7.5h2.5l.5-3h-3V8.5c0-.9.25-1.5 1.5-1.5H16.5V4.3c-.3-.04-1.15-.13-2.2-.13-2.2 0-3.7 1.35-3.7 3.8v2.1H8v3h2.6V21h2.9Z" />
    </svg>
  );
}

function LinkedinIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6.94 8.5H4.06V19.5H6.94V8.5ZM5.5 4C4.5 4 3.75 4.75 3.75 5.7C3.75 6.63 4.5 7.4 5.48 7.4H5.5C6.52 7.4 7.25 6.63 7.25 5.7C7.23 4.75 6.52 4 5.5 4ZM19.5 13.35C19.5 10.45 17.96 9.1 15.91 9.1C14.26 9.1 13.52 10 13.11 10.63V9.35H10.22C10.26 10.26 10.22 19.5 10.22 19.5H13.11V13.9C13.11 13.6 13.13 13.3 13.22 13.09C13.46 12.5 14 11.89 14.9 11.89C16.09 11.89 16.61 12.79 16.61 14.11V19.5H19.5V13.35Z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function TiktokIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16.6 3h-3.1v12.2a2.8 2.8 0 1 1-2.8-2.8c.3 0 .6 0 .9.1V9.3a6 6 0 1 0 5 5.9V9.1a7.4 7.4 0 0 0 4.4 1.4V7.4A4.4 4.4 0 0 1 16.6 3Z" />
    </svg>
  );
}

const SOCIALS = [
  { key: "facebook", label: "Facebook", icon: FacebookIcon },
  { key: "linkedin", label: "LinkedIn", icon: LinkedinIcon },
  { key: "instagram", label: "Instagram", icon: InstagramIcon },
  { key: "tiktok", label: "TikTok", icon: TiktokIcon },
] as const;

const DEFAULT_TEXT =
  "La plateforme des appels d'offres en Guinée. Marchés publics, ONG, bailleurs et entreprises privées : nous réunissons leurs avis, les résumons et les envoyons aux entreprises concernées.";

const COLUMNS = [
  {
    title: "AOMakity",
    links: [
      { href: siteHref("/a-propos"), label: "À propos" },
      { href: siteHref("/appels-d-offres"), label: "Appels d'offres" },
      { href: siteHref("/publier"), label: "Publier un AO" },
      { href: siteHref("/tarifs"), label: "Tarifs" },
    ],
  },
  {
    title: "Explorer",
    links: [
      { href: appHref("/sources"), label: "Sources" },
      { href: appHref("/acheteurs"), label: "Émetteurs" },
      { href: appHref("/a-venir"), label: "Marchés à venir" },
    ],
  },
];

export default function Footer() {
  const year = new Date().getFullYear();
  const settings = useSiteSettings();
  const socials = SOCIALS.filter((item) => settings?.[item.key]);
  const phone = settings?.contact_phone;

  return (
    <footer className="bg-darker text-white">
      <div className="mx-auto max-w-[1600px] px-5 pb-8 pt-10 sm:px-6 sm:pt-14 lg:px-10 2xl:px-14">
        <div className="grid grid-cols-2 gap-x-6 gap-y-9 sm:gap-10 lg:grid-cols-[1.5fr_1fr_1fr_1.3fr]">
          <div className="col-span-2 lg:col-span-1">
            <img src="/brand/logo-blanc.png" alt="AOMakity" width={150} height={30} className="h-7 w-auto" />
            <p className="mt-4 max-w-sm text-[15px] sm:mt-5 leading-relaxed text-white/65">
              {settings?.footer_text || DEFAULT_TEXT}
            </p>
            {socials.length > 0 && (
              <ul className="mt-6 flex gap-3">
                {socials.map(({ key, label, icon: Icon }) => (
                  <li key={key}>
                    <a
                      href={settings?.[key]}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={label}
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/70 transition hover:border-lime hover:text-lime-2"
                    >
                      <Icon />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-white/45">{column.title}</h2>
              <ul className="mt-3 text-[15px] text-white/75">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} className="inline-block py-1.5 transition hover:text-white">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div className="col-span-2 border-t border-white/10 pt-7 lg:col-span-1 lg:border-0 lg:pt-0">
            <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-white/45">Contact</h2>
            <ul className="mt-4 grid gap-4 text-[15px] text-white/75 sm:grid-cols-2 lg:grid-cols-1">
              {settings?.contact_email && (
                <li className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/8 text-lime-2">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <a href={`mailto:${settings.contact_email}`} className="break-all pt-1 transition hover:text-white">
                    {settings.contact_email}
                  </a>
                </li>
              )}
              {phone && (
                <li className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/8 text-lime-2">
                    <Phone className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <a href={`tel:${phone.replace(/[^0-9+]/g, "")}`} className="transition hover:text-white">
                    {phone}
                  </a>
                </li>
              )}
              <li className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/8 text-lime-2">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                </span>
                {settings?.contact_city || "Conakry, Guinée"}
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-9 flex flex-col gap-2 border-t border-white/10 pt-6 sm:mt-12 sm:gap-3 text-sm text-white/55 md:flex-row md:items-center md:justify-between">
          <span>© {year} AOMakity. Tous droits réservés.</span>
          <div className="flex flex-wrap gap-x-5">
            <a href="/mentions-legales" className="inline-block py-1.5 transition hover:text-white">
              Mentions légales
            </a>
            <a href="/conditions" className="inline-block py-1.5 transition hover:text-white">
              Conditions d'utilisation
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
