import Footer from "../components/Footer";
import { appHref } from "../lib/urls";

// Première version des conditions d'utilisation, rédigée à partir du fonctionnement réel de
// AOMakity (voir CLAUDE.md). À faire relire par un juriste avant lancement commercial : les points
// laissés à la décision de Kevin (remboursement, résiliation, éditeur légal, droit applicable)
// reposent sur des choix par défaut. Volontairement sans tirets dans le texte affiché.
const SECTIONS: { title: string; paragraphs: string[] }[] = [
  {
    title: "1. Objet",
    paragraphs: [
      "Les présentes conditions encadrent l'utilisation de AOMakity, une plateforme qui rassemble des appels d'offres publics et privés publiés en Guinée, les résume grâce à l'intelligence artificielle et t'alerte lorsqu'une opportunité correspond à ton activité.",
      "En créant un compte, en cliquant sur Continuer ou en te connectant avec Google, tu déclares avoir lu ces conditions et les accepter.",
    ],
  },
  {
    title: "2. Le service",
    paragraphs: [
      "AOMakity collecte des appels d'offres auprès de sources publiques et officielles, puis les affiche avec un résumé, une région et un secteur. Ces informations servent à te faire gagner du temps, mais elles ne remplacent pas le document original.",
      "Les résumés, les régions et les secteurs sont produits automatiquement. Ils peuvent contenir des erreurs ou des omissions. Avant de préparer une offre, vérifie toujours les conditions, les pièces exigées et la date limite dans le document officiel de l'organisme qui publie l'appel d'offres.",
      "AOMakity n'est pas partie aux marchés publiés, n'est pas l'acheteur et ne garantit ni l'exactitude, ni l'exhaustivité, ni la disponibilité permanente des appels d'offres affichés.",
    ],
  },
  {
    title: "3. Ton compte",
    paragraphs: [
      "Tu t'engages à fournir une adresse email valide et à garder ton mot de passe confidentiel. Tu es responsable de l'activité effectuée depuis ton compte.",
      "Tu peux te connecter avec ton compte Google. Dans ce cas, AOMakity ne reçoit de Google que les informations nécessaires à ton identification, notamment ton adresse email.",
      "Nous pouvons suspendre ou fermer un compte utilisé de manière abusive, frauduleuse ou contraire à ces conditions.",
    ],
  },
  {
    title: "4. Forfaits et paiement",
    paragraphs: [
      "AOMakity propose un forfait gratuit et des forfaits payants (Pro et Entreprise), facturés en francs guinéens, au mois ou à l'année. Le contenu et le prix de chaque forfait sont ceux affichés sur la page des tarifs au moment de ta souscription.",
      "Le paiement est traité par un prestataire de paiement externe. AOMakity ne conserve pas tes données de carte ou de paiement mobile.",
      "Tu peux résilier ton abonnement à tout moment. L'accès au forfait reste actif jusqu'à la fin de la période déjà payée. Les sommes versées ne sont pas remboursables, sauf erreur de facturation de notre part.",
      "Nous pouvons faire évoluer les prix et le contenu des forfaits. Toute modification s'applique à ta prochaine période de facturation et te sera annoncée à l'avance.",
    ],
  },
  {
    title: "5. Alertes et notifications",
    paragraphs: [
      "Selon ton forfait, AOMakity peut t'envoyer des alertes par email, et par WhatsApp pour le forfait Entreprise, lorsqu'un appel d'offres correspond à la fois aux secteurs et aux régions que tu suis. Les appels d'offres d'envergure nationale sont rattachés à tous les abonnés qui suivent le secteur concerné.",
      "Une alerte n'est pas garantie : elle dépend de la disponibilité des sources, de la qualité de leurs données et de la classification automatique. Ne compte pas sur AOMakity comme seule source de veille.",
    ],
  },
  {
    title: "6. Tes données personnelles",
    paragraphs: [
      "Nous collectons les données nécessaires au fonctionnement du service : ton adresse email, ton mot de passe (conservé sous forme d'empreinte irréversible, que personne ne peut relire), les informations de profil ou d'entreprise que tu renseignes, tes secteurs et régions suivis, ainsi que, si tu le fournis, ton numéro WhatsApp.",
      "Ces données servent à gérer ton compte, à t'envoyer les alertes et les messages liés au service, à traiter tes paiements et à améliorer AOMakity. Nous ne vendons pas tes données.",
      "AOMakity utilise des cookies strictement nécessaires à la connexion. Tu peux demander l'accès, la correction ou la suppression de tes données en écrivant à l'adresse de contact indiquée plus bas.",
    ],
  },
  {
    title: "7. Utilisation acceptable",
    paragraphs: [
      "Tu t'interdis d'extraire massivement le contenu de AOMakity par des moyens automatisés, de revendre l'accès au service, de perturber son fonctionnement ou de chercher à contourner ses protections.",
      "Les appels d'offres restent la propriété de leurs éditeurs. AOMakity ne revendique aucun droit sur leur contenu original, mais protège son propre travail de sélection, de résumé et de présentation.",
    ],
  },
  {
    title: "8. Responsabilité",
    paragraphs: [
      "AOMakity est fourni en l'état. Dans les limites permises par la loi, AOMakity ne peut pas être tenu responsable des décisions prises à partir des informations affichées, d'une opportunité manquée, d'une erreur dans un résumé ou d'une interruption temporaire du service.",
    ],
  },
  {
    title: "9. Modification des conditions",
    paragraphs: [
      "Nous pouvons mettre à jour ces conditions. La date de dernière mise à jour figure en haut de cette page. Continuer à utiliser AOMakity après une mise à jour vaut acceptation de la nouvelle version.",
    ],
  },
  {
    title: "10. Droit applicable et contact",
    paragraphs: [
      "Ces conditions sont soumises au droit guinéen. En cas de litige, nous chercherons d'abord une solution amiable avant toute action devant les tribunaux compétents de Guinée.",
      "Pour toute question, écris à kevinkandet05@gmail.com.",
    ],
  },
];

export default function ConditionsPage() {
  return (
    <div className="min-h-screen bg-white">
      <main className="mx-auto max-w-3xl px-6 py-16">
        <a href={appHref("/inscription")} className="text-sm font-semibold text-ink-soft hover:text-ink">
          ← Retour
        </a>

        <h1 className="mt-8 font-head text-3xl font-bold text-ink">Conditions d'utilisation</h1>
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
