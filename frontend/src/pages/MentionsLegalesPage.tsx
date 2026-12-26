import { CONTACT_EMAIL, CONTACT_PHONE } from "../lib/contact";
import Footer from "../components/Footer";
import { siteHref } from "../lib/urls";

// Mentions légales sans nom ni coordonnées personnelles (décision de Kevin du 26/12/2026).
// À compléter (raison sociale, RCCM, NIF, directeur de la publication) dès l'immatriculation
// de la société. À faire relire par un juriste. Volontairement sans tirets dans le texte affiché.
const SECTIONS: { title: string; paragraphs: string[] }[] = [
  {
    title: "Éditeur du site",
    paragraphs: [
      "AOMakity est un service basé à Conakry, Guinée. La structure juridique qui l'exploitera est en cours de création ; ses informations (raison sociale, immatriculation) seront publiées ici dès qu'elle existera.",
      `Email : ${CONTACT_EMAIL}. Téléphone : ${CONTACT_PHONE}.`,
    ],
  },
  {
    title: "Hébergement",
    paragraphs: [
      "Le site et ses services sont hébergés par Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, États-Unis.",
    ],
  },
  {
    title: "Prestataires techniques",
    paragraphs: [
      "Les paiements sont traités par des prestataires de paiement externes (Chariow, ChapChapPay). AOMakity ne conserve pas tes données de carte ou de paiement mobile.",
      "La connexion avec Google repose sur le service Google Identity Services. Les résumés et classements automatiques sont produits par des modèles d'intelligence artificielle hébergés par des fournisseurs tiers.",
    ],
  },
  {
    title: "Origine des informations",
    paragraphs: [
      "Les appels d'offres affichés proviennent de sources publiques (sites officiels, plateformes d'avis, bailleurs de fonds, presse). Ils restent la propriété de leurs éditeurs. AOMakity ajoute des résumés, des régions et des secteurs générés automatiquement, qui sont indicatifs et peuvent contenir des erreurs : consulte toujours le document officiel avant de soumissionner.",
    ],
  },
  {
    title: "Propriété intellectuelle",
    paragraphs: [
      "Le nom AOMakity, l'identité visuelle, les textes, les images et le code du site sont protégés. Toute reproduction ou réutilisation sans autorisation écrite est interdite, sauf pour un usage strictement personnel.",
    ],
  },
  {
    title: "Données personnelles",
    paragraphs: [
      `Le traitement de tes données personnelles est décrit dans nos conditions d'utilisation. Pour exercer tes droits d'accès, de correction ou de suppression, écris à ${CONTACT_EMAIL}.`,
    ],
  },
  {
    title: "Contact",
    paragraphs: [`Pour toute question ou réclamation, écris à ${CONTACT_EMAIL} ou appelle le ${CONTACT_PHONE}.`],
  },
];

export default function MentionsLegalesPage() {
  return (
    <div className="min-h-screen bg-white">
      <main className="mx-auto max-w-3xl px-6 py-16">
        <a href={siteHref("/")} className="text-sm font-semibold text-ink-soft hover:text-ink">
          ← Retour à l'accueil
        </a>

        <h1 className="mt-8 font-head text-3xl font-bold text-ink">Mentions légales</h1>
        <p className="mt-2 text-sm text-ink-soft">Dernière mise à jour : 26 décembre 2026</p>

        <div className="mt-10 space-y-10">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="font-head text-xl font-semibold text-ink">{section.title}</h2>
              <div className="mt-3 space-y-3 leading-relaxed text-ink-soft">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
