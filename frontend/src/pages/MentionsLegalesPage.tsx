import LegalLayout, { type LegalSection } from "../components/LegalLayout";
import { CONTACT_EMAIL, CONTACT_PHONE } from "../lib/contact";

// Mentions légales sans nom ni coordonnées personnelles (décision de Kevin du 26/12/2026).
// À compléter (raison sociale, RCCM, NIF, directeur de la publication) dès l'immatriculation
// de la société. À faire relire par un juriste. Volontairement sans tirets dans le texte affiché.
const SECTIONS: LegalSection[] = [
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
      "La météo vient de l'institut météorologique norvégien MET Norway (met.no), sous licence Creative Commons Attribution 4.0 (creativecommons.org/licenses/by/4.0). AOMakity simplifie ces prévisions, qui restent indicatives.",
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
    <LegalLayout
      path="/mentions-legales"
      title="Mentions légales"
      updated="2 janvier 2027"
      intro="Qui édite AOMakity, où le site est hébergé et d'où viennent les informations affichées."
      sections={SECTIONS}
    />
  );
}
