# Formulaire de profil — spécification validée (29/09/2026)

Décisions de Kevin : profil utilisateur pour tous les forfaits ; profil Organisation seulement pour Entreprise
(activé avec l'abonnement, pas à l'inscription) ; étape 3 obligatoire ; WhatsApp et phrase libre facultatifs ;
pas de mots-clés libres ; « ville » = préfecture (Conakry détaillé par communes) ; aucun choix « Autre localité » ;
écran de fin avec incitation à passer en Pro (voir `annonces-onboarding.md`).

## Profil utilisateur (trois écrans, après le code de vérification de l'email)

### Écran 1 — Qui es-tu ? (obligatoire)
- Prénom, nom (texte)
- Fonction (choix unique, liste élargie le 14/10/2026) : Dirigeant, gérant ou associé · Commercial ou développement des affaires · Responsable des marchés publics ou de la passation · Consultant ou expert indépendant · Comptable, juriste ou administratif · Représentant d'une ONG ou d'une institution · Étudiant ou en recherche d'opportunités · Autre
- Tu utilises AOMakity pour… (choix unique, avec une phrase d'aide sous chaque choix) : Répondre à des AO pour mon entreprise · en indépendant ou comme consultant · pour une ONG ou un cabinet · **Trouver des fournisseurs ou des prestataires** (nouveau ; l'app n'a pas encore de fonction dédiée aux acheteurs) · Surveiller le marché

### Écran 2 — Que cherches-tu ? (obligatoire)
- Secteurs (cases) : les 13 secteurs de `workers/tenders/src/taxonomy.ts`
- Régions (cases) : les 8 régions + « Toute la Guinée » (les AO nationaux sont toujours inclus)
- Types de marché (cases) : Fournitures · Travaux · Services · Consultance (`tenders.procurement_type`)

### Écran 3 — Pour finir (origine obligatoire ; phrase et WhatsApp facultatifs)
- **Retirés le 14/10/2026 (décision de Kevin)** : taille de marché visée, expérience des marchés publics, région et ville de résidence. Ils étaient enregistrés mais ne servaient à rien (ni classement, ni alertes) ; la taille n'était pas définie et les AO n'ont pas de montant fiable. Les valeurs déjà saisies restent en base (`users.market_size`, `experience`, `city_region`, `city`), elles ne sont plus lues ni écrites. À redemander le jour où une fonction les utilise.
- En une phrase, que fais-tu ou vends-tu ? (facultatif, 150 caractères ; l'IA en tirera des mots-clés propres)
- Numéro WhatsApp (facultatif) : préfixe +224 fixe + 9 chiffres formatés (mobile guinéen commençant par 6) ; lien « Numéro d'un autre pays ? » pour la diaspora (indicatif + numéro). Enregistré en `+224622123456` / `+33612345678` (`user/src/phone.ts`, `frontend/src/lib/phone.ts`, `components/PhoneField.tsx`)
- Comment as-tu connu AOMakity ? : Réseaux sociaux · Bouche à oreille · Recherche internet · Autre

## Profil Organisation (forfait Entreprise, avant le paiement)
Nom (obligatoire) · Type : Société / ONG / Cabinet ou bureau d'études / Coopérative ou association / Entreprise
individuelle / Autre (obligatoire) · Secteur principal (obligatoire) · Ville du siège, même liste que ci-dessous
(obligatoire) · Nombre d'employés : 1-5 / 6-20 / 21-50 / 51-200 / plus de 200 (obligatoire) · Numéro
d'immatriculation (facultatif) · Site web (facultatif) · Personne à facturer (obligatoire, pré-remplie).

## Liste des villes (région → préfecture)

Les 33 préfectures sont stables ; la réforme communale de 2024 ne les modifie pas. Conakry est une seule
préfecture : on y liste les communes.

| Région | Choix |
|---|---|
| Conakry | Kaloum · Dixinn · Matam · Matoto · Ratoma · Gbessia · Tombolia · Lambanyi · Sonfonia |
| Boké | Boké · Boffa · Fria · Gaoual · Koundara |
| Kindia | Kindia · Coyah · Dubréka · Forécariah · Télimélé |
| Mamou | Mamou · Dalaba · Pita |
| Labé | Labé · Koubia · Lélouma · Mali · Tougué |
| Faranah | Faranah · Dabola · Dinguiraye · Kissidougou |
| Kankan | Kankan · Kérouané · Kouroussa · Mandiana · Siguiri |
| Nzérékoré | Nzérékoré · Beyla · Guéckédou · Lola · Macenta · Yomou |

### À trancher avant de coder (sources contradictoires)
Faut-il ajouter à Conakry **Kassa**, **Kagbélen**, **Sanoyah** et **Manéah** ? Le projet de loi lu (PDF « Liste et
limites des nouvelles communes ») place Kagbélen dans la préfecture de Dubréka et Sanoyah/Manéah dans celle de
Coyah ; la presse annonce 13 communes à Conakry. En attendant le texte promulgué, on ne les liste pas : leurs
habitants choisissent Dubréka ou Coyah (préfectures de la région de Kindia), qui existent dans la liste.

## Données à enregistrer (`db-users`, à écrire)
- `users` : prénom, nom, fonction, usage, taille de marché, expérience, préfecture/commune, région, phrase libre, WhatsApp, origine
- `user_market_types` (user_id, type) ; secteurs et régions : tables existantes `alert_sectors` / `alert_regions`
- `companies` : type, ville, taille, immatriculation, site web (profil Organisation)
- Alertes réelles limitées par le forfait ; les autres choix restent dans le profil.
