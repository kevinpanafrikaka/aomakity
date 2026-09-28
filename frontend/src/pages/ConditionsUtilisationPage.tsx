// Brouillon rédigé par Claude (28/09/2026), pas un avis juridique professionnel — à faire
// relire par Kevin avant que Makony ait de vrais utilisateurs payants. Référencé depuis
// InscriptionPage.tsx (mention "en créant ton compte / en continuant, tu acceptes...").
export default function ConditionsUtilisationPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="px-6 py-6">
        <a href="/" className="text-sm font-semibold text-ink-soft hover:text-ink">
          ← Retour
        </a>
      </header>

      <main className="mx-auto max-w-2xl px-6 pb-24">
        <h1 className="font-head text-3xl font-bold text-ink">Conditions Générales d'Utilisation</h1>
        <p className="mt-2 text-sm text-ink-soft">Dernière mise à jour : 28 septembre 2026</p>

        <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-ink">
          <section>
            <h2 className="font-head text-xl font-bold text-ink">1. Objet</h2>
            <p className="mt-3">
              Les présentes conditions régissent l'utilisation de Makony, un service en ligne qui centralise,
              résume et notifie les appels d'offres publics et privés publiés en Guinée. En créant un compte ou en
              utilisant Makony, tu acceptes ces conditions dans leur intégralité.
            </p>
          </section>

          <section>
            <h2 className="font-head text-xl font-bold text-ink">2. Description du service</h2>
            <p className="mt-3">
              Makony collecte des appels d'offres auprès de sources publiques et privées (notamment l'ARMP et
              d'autres plateformes guinéennes), les résume à l'aide d'outils d'intelligence artificielle, et permet
              de les rechercher, de les filtrer et de recevoir des alertes par email et WhatsApp selon le plan
              souscrit (Free, Pro, Entreprise ou Custom).
            </p>
          </section>

          <section>
            <h2 className="font-head text-xl font-bold text-ink">3. Création de compte</h2>
            <p className="mt-3">
              Tu dois fournir une adresse email valide et des informations exactes sur ton entreprise (nom, secteur,
              région) pour créer un compte. Tu es responsable de la confidentialité de ton mot de passe et de toute
              activité effectuée depuis ton compte. Un compte créé via Google est soumis aux mêmes conditions qu'un
              compte créé par email et mot de passe.
            </p>
          </section>

          <section>
            <h2 className="font-head text-xl font-bold text-ink">4. Abonnements et paiement</h2>
            <p className="mt-3">
              Le plan Free est gratuit et sans limite de durée. Les plans Pro et Entreprise sont payants, facturés
              mensuellement ou annuellement, et réglés via ChapChapPay (Mobile Money). Un abonnement payant se
              renouvelle automatiquement à chaque échéance sauf résiliation de ta part ; il expire immédiatement en
              cas d'échec de paiement au renouvellement. Les montants affichés sur Makony au moment de la
              souscription font foi.
            </p>
          </section>

          <section>
            <h2 className="font-head text-xl font-bold text-ink">5. Contenu des appels d'offres et responsabilité</h2>
            <p className="mt-3">
              Les appels d'offres affichés sur Makony proviennent de sources tierces (organismes publics, plateformes
              privées) ; Makony les reproduit et les résume mais n'en est ni l'auteur ni le garant. Les résumés
              générés par intelligence artificielle peuvent contenir des erreurs ou omissions. Avant de soumettre une
              offre ou de prendre une décision, vérifie toujours les informations directement auprès de la source
              officielle ou du document original téléchargeable sur Makony. Makony ne peut être tenu responsable
              d'une opportunité manquée, d'une erreur dans un résumé, ou d'un retard de collecte d'une source.
            </p>
          </section>

          <section>
            <h2 className="font-head text-xl font-bold text-ink">6. Propriété intellectuelle</h2>
            <p className="mt-3">
              La marque Makony, son interface et son code sont la propriété de son éditeur. Les appels d'offres
              eux-mêmes restent la propriété de leurs auteurs d'origine ; Makony ne revendique aucun droit sur leur
              contenu.
            </p>
          </section>

          <section>
            <h2 className="font-head text-xl font-bold text-ink">7. Données personnelles</h2>
            <p className="mt-3">
              Makony collecte les données nécessaires au fonctionnement du service : email, mot de passe (chiffré),
              informations d'entreprise, préférences d'alerte (secteurs et régions suivis) et, si tu l'indiques, ton
              numéro WhatsApp. Ces données servent uniquement à faire fonctionner Makony (authentification,
              recherche, alertes, facturation) et ne sont jamais vendues à des tiers. Tu peux demander la
              suppression de ton compte et de tes données à tout moment en nous contactant (voir §11).
            </p>
          </section>

          <section>
            <h2 className="font-head text-xl font-bold text-ink">8. Résiliation</h2>
            <p className="mt-3">
              Tu peux cesser d'utiliser Makony et demander la clôture de ton compte à tout moment. Makony se réserve
              le droit de suspendre ou clôturer un compte en cas d'usage frauduleux, de non-paiement répété, ou de
              violation des présentes conditions.
            </p>
          </section>

          <section>
            <h2 className="font-head text-xl font-bold text-ink">9. Modification des présentes conditions</h2>
            <p className="mt-3">
              Makony peut modifier ces conditions pour refléter l'évolution du service. En cas de changement
              important, les utilisateurs actifs en seront informés par email. La poursuite de l'utilisation de
              Makony après notification vaut acceptation des nouvelles conditions.
            </p>
          </section>

          <section>
            <h2 className="font-head text-xl font-bold text-ink">10. Droit applicable</h2>
            <p className="mt-3">
              Les présentes conditions sont soumises au droit guinéen. Tout litige relatif à leur interprétation ou
              leur exécution relève des juridictions compétentes de Guinée.
            </p>
          </section>

          <section>
            <h2 className="font-head text-xl font-bold text-ink">11. Contact</h2>
            <p className="mt-3">
              Pour toute question sur ces conditions ou tes données personnelles, contacte-nous à{" "}
              <a href="mailto:kevinkandet05@gmail.com" className="underline hover:text-ink">
                kevinkandet05@gmail.com
              </a>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
