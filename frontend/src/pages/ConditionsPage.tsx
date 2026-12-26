import Footer from "../components/Footer";
import { appHref } from "../lib/urls";

// Première version des conditions d'utilisation, rédigée à partir du fonctionnement réel de
// AOMakity (voir CLAUDE.md). À faire relire par un juriste avant lancement commercial : les points
// laissés à la décision de Kevin (remboursement, résiliation, éditeur légal, droit applicable)
// reposent sur des choix par défaut. Volontairement sans tirets dans le texte affiché.
// Adresse de contact affichée dans les pages légales. Jamais l'adresse personnelle de Kevin
// (règle du 26/12/2026 : aucune information sur lui sur le site).
export const CONTACT_EMAIL = "A_CONFIRMER";

const SECTIONS: { title: string; paragraphs: string[] }[] = [
  {
    title: "1. Objet",
    paragraphs: [
      "Les présentes conditions encadrent l'utilisation de AOMakity, une plateforme qui rassemble les appels d'offres publiés en Guinée, les résume grâce à l'intelligence artificielle et t'alerte lorsqu'une opportunité te concerne.",
      "AOMakity permet aussi à des organisations (les « émetteurs ») de publier leurs propres appels d'offres et de recevoir les candidatures en ligne. Ces services ouvrent progressivement : les règles qui les concernent s'appliquent dès leur ouverture.",
      "En créant un compte, en cliquant sur Continuer ou en te connectant avec Google, tu déclares avoir lu ces conditions et les accepter.",
    ],
  },
  {
    title: "2. Les appels d'offres affichés",
    paragraphs: [
      "AOMakity collecte des appels d'offres auprès de sources publiques (sites officiels, plateformes d'avis, bailleurs de fonds, presse), puis les affiche avec un résumé, une région, un secteur et une date limite. Ces informations te font gagner du temps, mais elles ne remplacent pas le document original.",
      "Les résumés, les régions, les secteurs et les dates sont produits automatiquement. Ils peuvent contenir des erreurs ou des omissions. Avant de préparer une offre, vérifie toujours les conditions, les pièces exigées et la date limite dans le document officiel.",
      "Pour les appels d'offres collectés, AOMakity n'est pas partie au marché, n'est pas l'acheteur et ne garantit ni l'exactitude, ni l'exhaustivité, ni la disponibilité permanente des avis affichés.",
    ],
  },
  {
    title: "3. Ton compte",
    paragraphs: [
      "Tu t'engages à fournir une adresse email valide et à garder ton mot de passe confidentiel. Tu es responsable de l'activité effectuée depuis ton compte.",
      "Un abonnement ou un compte émetteur correspond à un seul compte. Si plusieurs personnes d'une même organisation l'utilisent, le titulaire du compte reste responsable de leur activité.",
      "Tu peux te connecter avec ton compte Google. Dans ce cas, AOMakity ne reçoit de Google que les informations nécessaires à ton identification, notamment ton adresse email.",
      "Nous pouvons suspendre ou fermer un compte utilisé de manière abusive, frauduleuse ou contraire à ces conditions.",
    ],
  },
  {
    title: "4. Forfaits et paiement",
    paragraphs: [
      "AOMakity propose un forfait Gratuit et deux forfaits payants : Nakry, qui alerte sur les appels d'offres situés à Conakry, et Nimba, qui alerte sur ceux de toute la Guinée. Ils sont payables en francs guinéens, au mois ou pour une durée longue (12 mois pour Nakry, 6 mois pour Nimba). Le contenu et le prix de chaque forfait sont ceux affichés sur la page des tarifs au moment du paiement.",
      "Il n'y a pas de prélèvement automatique : à la fin de la période payée, ton compte repasse au forfait Gratuit, sauf si tu paies une nouvelle période. Un nouveau paiement du même forfait s'ajoute à la fin de la période en cours.",
      "Offre de lancement : les organisations qui s'inscrivent entre le 12 janvier et le 7 février 2027 peuvent utiliser le forfait Nimba gratuitement pendant 30 jours, une seule fois par organisation, après avoir vérifié leur adresse email et complété leur profil d'entreprise. À la fin de l'essai, le compte repasse au forfait Gratuit sans aucun paiement.",
      "Le paiement est traité par un prestataire de paiement externe. AOMakity ne conserve pas tes données de carte ou de paiement mobile.",
      "Tu peux résilier ton abonnement à tout moment : l'accès reste actif jusqu'à la fin de la période déjà payée. Les sommes versées ne sont pas remboursables, sauf erreur de facturation de notre part.",
      "Nous pouvons faire évoluer les prix et le contenu des forfaits. Une modification ne s'applique jamais à une période déjà payée.",
    ],
  },
  {
    title: "5. Alertes et notifications",
    paragraphs: [
      "Avec un forfait payant, AOMakity t'envoie des alertes par email, dans l'application et sur ton appareil si tu l'as autorisé, lorsqu'un appel d'offres correspond aux secteurs que tu suis et à la zone de ton forfait.",
      "Une alerte n'est pas garantie : elle dépend de la disponibilité des sources, de la qualité de leurs données et de la classification automatique. Ne compte pas sur AOMakity comme seule source de veille.",
      "Tu peux arrêter chaque type de message depuis Mes messages ou par le lien présent dans chaque email.",
    ],
  },
  {
    title: "6. Publier un appel d'offres (émetteurs)",
    paragraphs: [
      "Avant sa première publication, une organisation émettrice est vérifiée par AOMakity. Nous pouvons refuser une organisation, retirer un avis ou suspendre un compte émetteur en cas de faux avis, d'information trompeuse ou de contenu illégal.",
      "Publier un appel d'offres se paie en crédits : un crédit couvre 15 jours de publication, et un avis peut rester en ligne 60 jours au plus. Repousser la date limite coûte les crédits correspondant aux jours ajoutés.",
      "Les crédits sont valables 12 mois à compter du dernier achat ; tout nouvel achat prolonge l'ensemble du solde. Ils ne sont ni remboursables ni transférables, y compris en cas d'annulation d'un avis. Chaque achat donne lieu à un reçu de paiement envoyé par email.",
      "L'émetteur est seul responsable du contenu de son avis, du déroulement de sa procédure et du choix de l'attributaire. AOMakity fournit l'outil de publication et de réception des candidatures, mais n'est pas partie au marché.",
    ],
  },
  {
    title: "7. Candidater en ligne",
    paragraphs: [
      "Pour un appel d'offres publié sur AOMakity par un émetteur, les candidatures se déposent uniquement sur AOMakity. Le dépôt est réservé aux comptes ayant un forfait payant (Nakry ou Nimba).",
      "L'émetteur fixe la liste des pièces à fournir. Tu reçois un accusé de réception horodaté. Tu peux remplacer tes pièces jusqu'à la date limite ; ensuite ton dossier est verrouillé.",
      "Ton dossier n'est transmis qu'à l'émetteur de l'appel d'offres. Celui-ci peut s'aider d'un pré-classement établi par l'intelligence artificielle d'après sa grille de critères. Ce pré-classement est indicatif : la décision appartient à l'émetteur, et c'est lui qui choisit de te communiquer ou non ta note.",
      "Après la date limite, l'émetteur dispose de 60 jours pour traiter les candidatures (prolongeables une fois de 30 jours). Les dossiers restent ensuite consultables par lui en lecture seule, puis ils sont supprimés un an après la date limite. La fiche de l'appel d'offres et le résultat publié sont conservés.",
    ],
  },
  {
    title: "8. Tes données personnelles",
    paragraphs: [
      "Nous collectons les données nécessaires au service : ton adresse email, ton mot de passe (conservé sous forme d'empreinte irréversible, que personne ne peut relire), les informations de profil ou d'organisation que tu renseignes (dont le RCCM et le NIF pour les entreprises), tes préférences d'alerte, l'historique de tes paiements et, si tu candidates, les pièces de ton dossier.",
      "Ces données servent à gérer ton compte, à t'envoyer les alertes et les messages liés au service, à traiter tes paiements, à transmettre tes candidatures et à améliorer AOMakity. Elles sont traitées par nos prestataires techniques (hébergement, paiement, envoi d'emails, intelligence artificielle) uniquement pour fournir le service. Nous ne vendons pas tes données.",
      "AOMakity utilise des cookies strictement nécessaires à la connexion. Tu peux demander l'accès, la correction ou la suppression de tes données en écrivant à l'adresse de contact indiquée plus bas.",
    ],
  },
  {
    title: "9. Utilisation acceptable",
    paragraphs: [
      "Tu t'interdis d'extraire massivement le contenu de AOMakity par des moyens automatisés, de revendre l'accès au service, de perturber son fonctionnement ou de chercher à contourner ses protections.",
      "Les appels d'offres restent la propriété de leurs éditeurs. AOMakity ne revendique aucun droit sur leur contenu original, mais protège son propre travail de sélection, de résumé et de présentation.",
    ],
  },
  {
    title: "10. Responsabilité",
    paragraphs: [
      "AOMakity est fourni en l'état. Dans les limites permises par la loi, AOMakity ne peut pas être tenu responsable des décisions prises à partir des informations affichées, d'une opportunité manquée, d'une erreur dans un résumé ou un pré-classement, ni d'une interruption temporaire du service.",
    ],
  },
  {
    title: "11. Modification des conditions",
    paragraphs: [
      "Nous pouvons mettre à jour ces conditions. La date de dernière mise à jour figure en haut de cette page. Les changements importants te sont annoncés à l'avance. Continuer à utiliser AOMakity après une mise à jour vaut acceptation de la nouvelle version.",
    ],
  },
  {
    title: "12. Droit applicable et contact",
    paragraphs: [
      "Ces conditions sont soumises au droit guinéen. En cas de litige, nous chercherons d'abord une solution amiable avant toute action devant les tribunaux compétents de Guinée.",
      `Pour toute question, écris à ${CONTACT_EMAIL}.`,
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
