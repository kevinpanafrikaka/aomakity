import { useEffect, useState } from "react";
import { ArrowRight, BellRing, Building2, FileSearch, HandHeart, Link2, MapPin, Megaphone, Radar, ScrollText, Sparkles, Unlock } from "lucide-react";
import PublicNav from "../components/landing/PublicNav";
import Footer from "../components/Footer";
import { useSignedIn } from "../hooks/useSignedIn";
import RotatingWord from "../components/landing/RotatingWord";
import SourcesOrbit from "../components/landing/SourcesOrbit";
import { SourceAvatar } from "../components/SourceBadge";
import { fetchSources, fetchTenderCount, type SourceProfile } from "../lib/api";
import { appHref, siteHref } from "../lib/urls";

// Page « À propos » (26/12/2026, plan validé par Kevin) : 4 blocs seulement (hero court, comment ça marche,
// chiffres + engagements, « Conçu à Conakry »). Règles de Kevin : aucune information personnelle sur lui, contact =
// « Conakry, Guinée ». Règle de contenu : n'écrire que ce qui est vrai aujourd'hui (pas de « couverture complète »,
// pas de « temps réel », pas de promesse absolue sur l'IA).

const STEPS = [
  {
    icon: Radar,
    title: "On collecte",
    text: "Nos robots passent sur chaque source, toutes les heures pour la plupart, et récupèrent les nouveaux avis.",
  },
  {
    icon: FileSearch,
    title: "On lit",
    text: "Les avis en PDF, même scannés ou en images, sont lus et transformés en texte.",
  },
  {
    icon: Sparkles,
    title: "On résume",
    text: "L'IA écrit un résumé clair : objet, conditions, pièces à fournir, date limite. Les dates et les chiffres sont vérifiés dans le texte de l'avis.",
  },
  {
    icon: BellRing,
    title: "On te prévient",
    text: "Avec un forfait Pro ou Entreprise, tu reçois les avis de tes secteurs et de tes régions par email, dans l'application et sur ton téléphone.",
  },
];

const PROMISES = [
  {
    icon: Link2,
    title: "La source est toujours citée",
    text: "Chaque avis indique d'où il vient, avec un lien vers l'annonce d'origine.",
  },
  {
    icon: ScrollText,
    title: "Le document officiel fait foi",
    text: "Le résumé t'aide à trier. Avant de répondre, lis toujours l'avis d'origine.",
  },
  {
    icon: Unlock,
    title: "Chercher reste gratuit",
    text: "La recherche et les résumés sont gratuits, sans limite. Les alertes sont dans les forfaits payants.",
  },
];

// Mot qui change dans le titre de la carte finale (26/12/2026) : tous au masculin pluriel, pour s'accorder avec
// « guinéens ». Liste proposée à Kevin, à confirmer.
const AUDIENCE_WORDS = ["professionnels", "entrepreneurs", "consultants", "fournisseurs", "prestataires"];

const AUDIENCES = [
  { icon: Building2, title: "Entreprises et consultants", text: "Les appels d'offres de ton secteur, chaque jour." },
  { icon: HandHeart, title: "ONG et associations", text: "Les appels à projets des bailleurs et des agences." },
  { icon: Megaphone, title: "Organismes qui publient", text: "Ton appel d'offres vu par les bons candidats." },
];

function formatCount(value: number | null): string {
  return value === null ? "—" : value.toLocaleString("fr-FR");
}

export default function AboutPage() {
  const signedIn = useSignedIn();
  const [sourceList, setSourceList] = useState<SourceProfile[]>([]);
  const [sources, setSources] = useState<number | null>(null);
  const [tenders, setTenders] = useState<number | null>(null);

  useEffect(() => {
    fetchSources()
      .then((list) => {
        setSources(list.length);
        // Les sources qui ont un logo d'abord, puis les plus actives.
        setSourceList(
          [...list].sort((a, b) => Number(Boolean(b.logo_url)) - Number(Boolean(a.logo_url)) || b.tender_count - a.tender_count)
        );
      })
      .catch(() => undefined);
    fetchTenderCount().then(setTenders).catch(() => undefined);
  }, []);

  const signupHref = appHref(signedIn ? "/app" : "/inscription");

  return (
    <div className="min-h-screen bg-[#f7f9f5]">
      <PublicNav overDark />

      <main>
        {/* Hero court : pas de recherche ni de visuel, il pose le constat. */}
        <section aria-labelledby="about-title" className="relative overflow-hidden bg-darker pb-16 pt-14 sm:pb-20 sm:pt-20">
          <div className="relative mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)] items-center gap-10 px-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:px-10 xl:grid-cols-[minmax(0,1fr)_460px] 2xl:px-14">
            <div>
            <h1
              id="about-title"
              className="font-head max-w-4xl text-[clamp(2rem,4.4vw,3.75rem)] lg:text-[clamp(2.5rem,3.5vw,3.5rem)] font-bold leading-[1.08] tracking-[-0.03em] text-white"
            >
              Les appels d'offres de Guinée sont partout. <span className="italic text-lime-2">Nous les rassemblons.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/75">
              Sites officiels, journaux, bailleurs, ONG, entreprises minières : les avis sont publiés à des dizaines d'endroits,
              souvent en PDF scannés. AOMakity les réunit au même endroit et te signale ceux qui te concernent.
            </p>
            {/* Téléphone et tablette : une rangée de logos à la place du visuel. */}
            {sourceList.length > 0 && (
              <div className="mt-7 flex items-center gap-3 lg:hidden" aria-hidden="true">
                <div className="flex -space-x-2.5">
                  {sourceList.slice(0, 6).map((source) => (
                    <span key={source.id} className="rounded-full ring-2 ring-darker">
                      <SourceAvatar source={source} size={36} />
                    </span>
                  ))}
                </div>
                {sources !== null && sources > 6 && <span className="text-sm font-semibold text-white/70">+{sources - 6} sources</span>}
              </div>
            )}
            </div>
            <div className="hidden lg:block">
              <SourcesOrbit sources={sourceList} />
            </div>
          </div>
        </section>

        {/* Comment ça marche : 4 étapes. */}
        <section aria-labelledby="about-steps" className="mx-auto max-w-[1600px] px-5 py-14 sm:px-6 sm:py-20 lg:px-10 2xl:px-14">
          <h2 id="about-steps" className="font-head text-3xl font-bold text-ink sm:text-4xl">
            Comment ça marche
          </h2>
          <ol className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, index) => (
              <li key={title} className="relative rounded-2xl border border-line bg-white p-6">
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-lime/15 text-lime-deep">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-head text-3xl font-bold text-ink/10" aria-hidden="true">
                    {index + 1}
                  </span>
                </div>
                <h3 className="mt-4 !font-sans text-lg font-bold text-ink">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Chiffres du jour (lus en direct) et engagements. */}
        <section aria-labelledby="about-promises" className="border-y border-line bg-white">
          <div className="mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)] gap-10 px-5 py-14 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16 lg:px-10 2xl:px-14">
            <div>
              <h2 className="font-head text-3xl font-bold text-ink sm:text-4xl">Aujourd'hui sur AOMakity</h2>
              <dl className="mt-8 grid grid-cols-2 gap-4">
                <div className="rounded-2xl bg-[#f7f9f5] p-5">
                  <dt className="text-sm text-ink-soft">sources suivies</dt>
                  <dd className="font-head order-first text-4xl font-bold text-ink">{formatCount(sources)}</dd>
                </div>
                <div className="rounded-2xl bg-[#f7f9f5] p-5">
                  <dt className="text-sm text-ink-soft">appels d'offres en cours</dt>
                  <dd className="font-head order-first text-4xl font-bold text-lime-deep">{formatCount(tenders)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-sm text-ink-soft">Chiffres mis à jour à chaque visite.</p>
            </div>
            <div>
              <h2 id="about-promises" className="font-head text-3xl font-bold text-ink sm:text-4xl">
                Nos engagements
              </h2>
              <ul className="mt-8 space-y-6">
                {PROMISES.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="flex gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line text-lime-deep">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="!font-sans text-lg font-bold text-ink">{title}</h3>
                      <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Conçu à Conakry : sans nom ni photo (règle de Kevin). */}
        <section aria-label="Conçu pour les professionnels guinéens" className="mx-auto max-w-[1600px] px-5 py-14 sm:px-6 sm:py-20 lg:px-10 2xl:px-14">
          <div className="relative overflow-hidden rounded-3xl bg-darker text-white">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-48 -right-32 h-[460px] w-[460px] rounded-full border border-white/5"
              style={{ boxShadow: "0 0 0 50px rgba(124,179,66,0.05), 0 0 0 120px rgba(124,179,66,0.03)" }}
            />
            <div className="relative grid grid-cols-[minmax(0,1fr)] gap-10 px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-14">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-lime-2">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  Conakry, Guinée
                </p>
                <h2 aria-label="Conçu pour les professionnels guinéens." className="font-head mt-5 text-3xl font-bold leading-tight sm:text-[2.6rem]">
                  Conçu pour les <RotatingWord words={AUDIENCE_WORDS} className="italic text-lime-2" /> guinéens.
                </h2>
                <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/75">
                  Un seul endroit pour suivre les appels d'offres du pays, sans courir après chaque site.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <a
                    href={signupHref}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-lime px-6 font-semibold text-darker transition hover:bg-lime-2"
                  >
                    {signedIn ? "Ouvrir mon espace" : "Créer un compte gratuit"}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href={siteHref("/publier")}
                    className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/25 px-6 font-semibold text-white transition hover:border-white/60"
                  >
                    Publier un appel d'offres
                  </a>
                </div>
              </div>
              <ul className="grid gap-3">
                {AUDIENCES.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime/15 text-lime-2">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="!font-sans font-bold text-white">{title}</h3>
                      <p className="mt-0.5 text-[15px] leading-snug text-white/65">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
