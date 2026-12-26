import Footer from "../components/Footer";
import { siteHref } from "../lib/urls";

// Première version des mentions légales, à faire relire par un juriste avant lancement
// commercial. Éditeur = Kevin à titre personnel (choix du 28/09/2026 : PaanaHub n'est pas
// encore immatriculée et ne doit pas apparaître dans l'UI sans demande explicite). Adresse
// limitée à la ville. À mettre à jour dès que la structure juridique existe. Volontairement
// sans tirets dans le texte affiché.
const SECTIONS: { title: string; paragraphs: string[] }[] = [
  {
    title: "Éditeur du site",
    paragraphs: [
      "AOMakity est édité par Kevin Panafrikaka, à titre individuel.",
      "Statut : entrepreneur individuel, immatriculation non encore effectuée.",
      "Localisation : Conakry, Guinée.",
      "Email : kevinkandet05@gmail.com. Téléphone : +224 629 536 227.",
    ],
  },
  {
    title: "Directeur de la publication",
    paragraphs: ["Kevin Panafrikaka."],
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
      "Le paiement des abonnements est traité par ChapChapPay, un prestataire de paiement externe. AOMakity ne conserve pas tes données de carte ou de paiement mobile.",
      "La connexion avec Google repose sur le service Google Identity Services. Les résumés et classements automatiques sont produits par des modèles d'intelligence artificielle hébergés par des fournisseurs tiers.",
    ],
  },
  {
    title: "Origine des informations",
    paragraphs: [
      "Les appels d'offres affichés proviennent de sources publiques et officielles. Ils restent la propriété de leurs éditeurs. AOMakity ajoute des résumés, des régions et des secteurs générés automatiquement, qui sont indicatifs et peuvent contenir des erreurs : consulte toujours le document officiel avant de soumissionner.",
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
      "Le traitement de tes données personnelles est décrit dans nos conditions d'utilisation. Pour exercer tes droits d'accès, de correction ou de suppression, écris à kevinkandet05@gmail.com.",
    ],
  },
  {
    title: "Contact",
    paragraphs: ["Pour toute question ou réclamation, écris à kevinkandet05@gmail.com."],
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
        <p className="mt-2 text-sm text-ink-soft">Dernière mise à jour : 28 septembre 2026</p>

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
