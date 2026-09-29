# Annonces après le formulaire de profil — textes à valider

Version de travail, à relire par Kevin. Les textes entre `{accolades}` sont remplis par le code avec des valeurs réelles
(jamais inventées). Règles : « AOMakity » seulement ; chiffres exacts tirés de la base ; une seule action principale par
annonce ; ton direct et poli, en « tu » comme sur le site ; aucune promesse chiffrée qu'on ne peut pas tenir.

Variables : `{prenom}`, `{n_ao}` (AO actifs correspondant au profil), `{secteurs}`, `{regions}`, `{heure}` (heure du
rapport quotidien), `{titre_ao}`, `{region_ao}`, `{n_secteurs}`, `{n_regions}`.

---

## 1. Écran de fin du formulaire (une variante selon le forfait et le résultat)

### 1.1 Free, au moins un AO correspondant
- Titre : **Ton profil est prêt, {prenom}**
- Corps : {n_ao} appels d'offres actifs correspondent à ce que tu cherches. Avec Free, tu les retrouves en cherchant dans AOMakity. Avec Pro, on te prévient chaque jour par email, sans que tu aies à chercher.
- Bouton principal : **Activer mes alertes (Pro, 79 000 GNF/mois)**
- Bouton secondaire : Continuer avec Free
- Petite ligne : Tes choix sont enregistrés. Ils s'activent dès que tu passes en Pro.

### 1.2 Free, un seul AO correspondant (accord au singulier)
- Titre : **Ton profil est prêt, {prenom}**
- Corps : 1 appel d'offres actif correspond à ce que tu cherches. Avec Free, tu le retrouves en cherchant dans AOMakity. Avec Pro, on te prévient dès qu'un nouveau arrive.
- Boutons : identiques à 1.1

### 1.3 Free, aucun AO correspondant pour l'instant
- Titre : **Ton profil est prêt, {prenom}**
- Corps : Aucun appel d'offres actif ne correspond encore à ton profil, mais nous en collectons chaque jour. Avec Pro, on te prévient dès qu'il en arrive un.
- Bouton principal : **Activer mes alertes (Pro, 79 000 GNF/mois)**
- Bouton secondaire : Continuer avec Free

### 1.4 Pro
- Titre : **Ton profil est prêt, {prenom}**
- Corps : Tes alertes portent sur {secteurs} et {regions}. Les appels d'offres nationaux sont toujours inclus. Ton premier rapport arrive demain à {heure}.
- Bouton principal : **Ouvrir AOMakity**

### 1.5 Pro, avec plus de choix que la limite du forfait
- Ajouter sous le corps de 1.4 : Tu as choisi {n_secteurs} secteurs et {n_regions} régions. Ton forfait en suit 3 et 2. Les autres restent enregistrés dans ton profil. Avec Entreprise, ils sont tous actifs.
- Lien discret : Voir le forfait Entreprise

### 1.6 Entreprise
- Titre : **Ton profil est prêt, {prenom}**
- Corps : Alertes instantanées, rapport quotidien, export CSV et WhatsApp sont actifs pour tous tes secteurs et toutes tes régions.
- Bouton principal : **Ouvrir AOMakity**

---

## 2. Annonces dans l'application

### 2.1 Bandeau permanent pour les comptes Free (discret, fermable pour la session)
- Texte : Tes alertes sont désactivées. Passe en Pro pour être prévenu chaque jour des appels d'offres qui te correspondent.
- Bouton : Voir Pro

### 2.2 Nouvel AO correspondant (compte Free, affiché dans la liste, pas d'email)
- Texte : Nouveau : « {titre_ao} » correspond à ton profil ({region_ao}).
- Bouton : Voir l'appel d'offres

### 2.3 Profil incomplet
- Texte : Il manque quelques informations à ton profil pour affiner tes recommandations.
- Bouton : Compléter mon profil

### 2.4 Limite du forfait Pro atteinte (au moment de modifier ses alertes)
- Texte : Ton forfait Pro suit 3 secteurs et 2 régions. Retire-en un pour en ajouter un autre, ou passe en Entreprise pour tout suivre.
- Boutons : Modifier mes choix · Voir Entreprise

### 2.5 Profil enregistré (confirmation courte)
- Texte : Profil mis à jour.

---

## 3. Emails de bienvenue (sans lien de connexion ; un seul lien vers l'application)

Expéditeur et pied de page : AOMakity.

### 3.1 Free
- Objet : Ton profil AOMakity est prêt
- Corps :
  Bonjour {prenom},

  Ton profil est enregistré. Aujourd'hui, {n_ao} appels d'offres actifs correspondent à ce que tu cherches.

  Avec Free, tu peux chercher dans tous les appels d'offres collectés et lire leur résumé. Pour être prévenu chaque jour, sans avoir à chercher, passe en Pro.

  Ouvrir AOMakity

  L'équipe AOMakity

### 3.2 Pro
- Objet : Tes alertes AOMakity sont actives
- Corps :
  Bonjour {prenom},

  Tes alertes portent sur {secteurs} et {regions} (les appels d'offres nationaux sont inclus). Ton premier rapport arrive demain à {heure}.

  Ouvrir AOMakity

  L'équipe AOMakity

### 3.3 Entreprise
- Objet : Bienvenue sur AOMakity Entreprise
- Corps :
  Bonjour {prenom},

  Ton organisation {organisation} est enregistrée. Tu reçois les alertes instantanées et le rapport quotidien pour tous tes secteurs et toutes tes régions, avec export CSV et WhatsApp.

  Ouvrir AOMakity

  L'équipe AOMakity

---

## 4. Passage au forfait Entreprise

### 4.1 Avant le profil Organisation
- Titre : **Décris ton organisation**
- Corps : Le forfait Entreprise est lié à ton organisation. Quelques informations suffisent, et l'immatriculation est facultative.
- Bouton : Continuer

### 4.2 Après le paiement
- Titre : **Ton forfait Entreprise est actif**
- Corps : Tes alertes instantanées, ton rapport quotidien, l'export CSV et WhatsApp sont maintenant disponibles.
- Bouton : Ouvrir AOMakity

---

## 5. Messages d'erreur du formulaire

- Champ manquant : Ce champ est nécessaire pour continuer.
- Aucun secteur choisi : Choisis au moins un secteur.
- Aucune région choisie : Choisis au moins une région ou « Toute la Guinée ».
- Numéro de téléphone invalide : Ce numéro ne semble pas valide. Vérifie-le.
- Problème de connexion : Impossible d'enregistrer pour le moment. Vérifie ta connexion et réessaie.

---

## Points à décider avant de coder
1. Le tarif exact affiché dans le bouton de 1.1 (79 000 GNF/mois) suit la carte de tarification actuelle.
2. Le chiffre `{n_ao}` dépend de la classification par type de marché : sans elle, il ne repose que sur le secteur et la région.
3. Fréquence maximale de l'annonce 2.1 (proposition : une fois par session, fermable).
