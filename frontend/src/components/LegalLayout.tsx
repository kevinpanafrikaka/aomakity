import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, Mail, Phone } from "lucide-react";
import PublicNav from "./landing/PublicNav";
import Footer from "./Footer";
import { CONTACT_EMAIL, CONTACT_PHONE } from "../lib/contact";
import { siteHref } from "../lib/urls";

// Mise en page commune des pages légales (Conditions, Mentions légales), demande de Kevin du 26/12/2026 :
// bandeau sombre comme les autres pages du site, onglets entre les deux pages, sommaire fixe à gauche sur
// ordinateur (repliable sur téléphone), sections numérotées avec ancres, carte de contact à la fin.

export type LegalSection = { title: string; paragraphs: string[] };

const LEGAL_PAGES = [
  { href: siteHref("/conditions"), path: "/conditions", label: "Conditions d'utilisation" },
  { href: siteHref("/mentions-legales"), path: "/mentions-legales", label: "Mentions légales" },
];

const slug = (i: number) => `section-${i + 1}`;

export default function LegalLayout({
  path,
  title,
  updated,
  intro,
  summary,
  sections,
}: {
  path: string;
  title: string;
  updated: string;
  intro: string;
  summary?: ReactNode;
  sections: LegalSection[];
}) {
  const [active, setActive] = useState(0);

  // Section en cours de lecture, pour la surligner dans le sommaire.
  useEffect(() => {
    const nodes = sections.map((_, i) => document.getElementById(slug(i))).filter(Boolean) as HTMLElement[];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(Number(visible[0].target.id.replace("section-", "")) - 1);
      },
      { rootMargin: "-90px 0px -60% 0px" },
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [sections]);

  const toc = (
    <ol className="space-y-1">
      {sections.map((s, i) => (
        <li key={s.title}>
          <a
            href={`#${slug(i)}`}
            className={`flex gap-3 rounded-lg px-3 py-2 text-sm leading-snug transition-colors ${
              active === i ? "bg-lime/15 font-semibold text-ink" : "text-ink-soft hover:bg-surface hover:text-ink"
            }`}
          >
            <span className={`w-5 shrink-0 tabular-nums ${active === i ? "text-lime-deep" : "text-ink-soft/70"}`}>{i + 1}.</span>
            <span>{s.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="min-h-screen bg-surface">
      <PublicNav overDark />

      <main>
        <section aria-labelledby="legal-title" className="bg-darker pb-24 pt-12 sm:pb-28 sm:pt-16">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-10">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-lime-2">Informations légales</p>
            <h1 id="legal-title" className="mt-3 font-head text-[clamp(2rem,4vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.02em] text-white">
              {title}
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-white/75">{intro}</p>
            <p className="mt-5 inline-flex rounded-full bg-white/10 px-3 py-1 text-sm text-white/80">Dernière mise à jour : {updated}</p>
          </div>
        </section>

        <div className="mx-auto -mt-14 max-w-6xl px-5 pb-20 sm:px-6 lg:px-10">
          {/* Onglets entre les deux pages légales. */}
          <nav aria-label="Pages légales" className="mb-6 inline-flex rounded-full bg-white p-1 shadow-sm ring-1 ring-black/5">
            {LEGAL_PAGES.map((p) => (
              <a
                key={p.path}
                href={p.href}
                aria-current={p.path === path ? "page" : undefined}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                  p.path === path ? "bg-darker text-white" : "text-ink-soft hover:text-ink"
                }`}
              >
                {p.label}
              </a>
            ))}
          </nav>

          <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
            {/* Sommaire : fixe à gauche sur ordinateur, repliable sur téléphone. */}
            <aside className="hidden lg:block">
              <div className="sticky top-24 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-black/5">
                <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-[0.12em] text-ink-soft">Sommaire</p>
                {toc}
              </div>
            </aside>

            <div className="min-w-0">
              <details className="group mb-6 rounded-2xl bg-white p-2 shadow-sm ring-1 ring-black/5 lg:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm font-semibold text-ink">
                  Sommaire ({sections.length} parties)
                  <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="pt-1">{toc}</div>
              </details>

              {summary && (
                <div className="mb-6 rounded-2xl border border-lime/40 bg-lime/10 p-5 sm:p-6">
                  <p className="font-head text-lg font-semibold text-ink">En bref</p>
                  <div className="mt-3 text-ink-soft">{summary}</div>
                </div>
              )}

              <div className="rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                {sections.map((s, i) => (
                  <section
                    key={s.title}
                    id={slug(i)}
                    aria-labelledby={`${slug(i)}-title`}
                    className="scroll-mt-24 border-b border-line p-5 last:border-b-0 sm:p-8"
                  >
                    <h2 id={`${slug(i)}-title`} className="flex items-baseline gap-3 font-head text-xl font-semibold text-ink sm:text-2xl">
                      <span className="flex h-8 w-8 shrink-0 translate-y-1 items-center justify-center rounded-full bg-darker text-sm font-bold text-lime-2">
                        {i + 1}
                      </span>
                      <span>{s.title}</span>
                    </h2>
                    <div className="mt-4 space-y-3 leading-relaxed text-ink-soft sm:pl-11">
                      {s.paragraphs.map((p) => (
                        <p key={p}>{p}</p>
                      ))}
                    </div>
                  </section>
                ))}
              </div>

              {/* Carte de contact. */}
              <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-darker p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-8">
                <div>
                  <p className="font-head text-xl font-semibold">Une question ?</p>
                  <p className="mt-1 text-white/70">Écris-nous ou appelle-nous, nous te répondons.</p>
                </div>
                <div className="flex flex-col gap-2 sm:items-end">
                  <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-2 font-semibold text-lime-2 hover:underline">
                    <Mail className="h-4 w-4" aria-hidden /> {CONTACT_EMAIL}
                  </a>
                  <a href={`tel:${CONTACT_PHONE.replace(/\s/g, "")}`} className="inline-flex items-center gap-2 font-semibold text-lime-2 hover:underline">
                    <Phone className="h-4 w-4" aria-hidden /> {CONTACT_PHONE}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
