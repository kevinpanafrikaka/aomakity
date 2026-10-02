# Améliorations à faire (liste tenue avec Kevin)

Idées validées ou notées, **pas urgentes**, à reprendre quand le moment vient. Ajouter ici toute nouvelle idée ; le détail technique est dans `CLAUDE.md`.

## Infrastructure

### Secrets Store de Cloudflare (ajouté le 01/10/2026, demande de Kevin)
- **Quoi** : coffre-fort de secrets au niveau du **compte** Cloudflare (menu Stockage et bases de données › Secrets Store). Un secret créé une fois se lie à plusieurs workers. Journal d'accès et rôles inclus. Limite : 100 secrets par magasin.
- **État** : le magasin existe, **vide (0/100)**. Rien n'y est branché ; les secrets sont posés worker par worker avec `wrangler secret put`.
- **Pourquoi** : changer une clé partagée en un seul endroit au lieu de plusieurs (risque d'oubli), et savoir qui y accède.
- **Candidats** : `INTERNAL_SECRET` (liens de désabonnement, communications internes), `REMOTE_GATEWAY_SECRET` / `REMOTE_RENDER_SECRET` (renforts Efficience Globale), clé ChapChapPay, clés VAPID, clé DeepSeek.
- **Comment** : créer le secret avec la portée `workers`, ajouter un bloc `[[secrets_store_secrets]]` (binding, `store_id`, `secret_name`) dans le `wrangler.toml` du worker, lire la valeur par `await env.BINDING.get()` (à vérifier dans la doc au moment de le faire, l'accès diffère d'un secret classique), puis supprimer l'ancien secret du worker.
- **Précautions** : migrer **un secret à la fois**, commencer par un secret peu critique, vérifier par un appel réel après chaque migration ; **ne pas toucher** à la clé ChapChapPay ni au webhook sans test de paiement. Ne jamais coller la valeur d'un secret dans une capture ou une discussion. Un bon moment : en changeant de clé, ou à l'achat du domaine.
- **Priorité** : basse. Tout fonctionne aujourd'hui.

### Protéger l'administration avec Cloudflare Access (ajouté le 01/10/2026, demande de Kevin)
- **Quoi** : Zero Trust › Access. Mettre une connexion Cloudflare devant les routes d'administration (`/api/admin/health`, `/events`, `/stats`, `/sources` : worker `monitoring` et `collector` via `api-gateway`), en plus du contrôle administrateur actuel (`requireAdmin` dans `api-gateway/src/router.ts`).
- **Pourquoi** : une deuxième barrière avant même d'atteindre le code ; journal des accès.
- **Quand** : plus simple avec le domaine `aomakity.com` (application Access sur un nom d'hôte). Ne pas lancer l'assistant « Commencer » de Zero Trust sans projet précis : il crée une organisation Zero Trust.
- **Priorité** : basse. Le reste de Zero Trust (filtrage des appareils, tunnels, passerelles) ne sert à rien tant qu'il n'y a pas d'équipe ni de réseau à protéger.
- **Piste lointaine, non retenue pour l'instant** : Monetization Gateway (faire payer les agents d'IA qui lisent un site ou une API, accès sur demande). Nos données viennent de sources tierces : ne rien revendre tel quel ; seuls nos résumés, classements et fiches acheteurs nous appartiennent. À étudier avec un juriste, pas avant la fin du produit.

### Turnstile (anti-robots) sur les formulaires d'authentification (ajouté le 01/10/2026, demande de Kevin)
- **Quoi** : « Sécurité des applications › Turnstile », vérification « tu n'es pas un robot » gratuite (20 widgets), indépendante des autres services Cloudflare (pas besoin de domaine à nous). Le jeton du widget doit **obligatoirement** être vérifié côté serveur (Siteverify) ; il expire en 5 minutes et ne sert qu'une fois.
- **Où** : `/signup/send-code` (envoie un email), mot de passe oublié (envoie un email), connexion.
- **Déjà en place** (`workers/auth/src/index.ts`, `rate-limit.ts`) : limites par IP et par email : envoi du code d'inscription 10/h par IP et 3/h par email, mot de passe oublié 3/h par IP, connexion 10 / 15 min par IP et 5 / 15 min par email, inscription 5/h par IP, code à 6 chiffres limité à 5 essais.
- **Risque restant** : un réseau de robots qui change d'adresse IP et d'email pourrait quand même déclencher beaucoup d'envois (quota Brevo, réputation de l'expéditeur).
- **Priorité** : moyenne-basse. À faire avant l'ouverture au public. Autres outils du menu (WAF, Security Insights, BotBase réservé à Enterprise) : rien à faire avant l'achat du domaine ; le WAF protégera alors `aomakity.com` et `api.aomakity.com`.

### Images Cloudflare : logos en bonne taille (ajouté le 01/10/2026, demande de Kevin)
- **Quoi** : menu Images & Stream › Transformations. Livrer les logos des sources et des acheteurs (et les miniatures d'annonces en image) à la taille réellement affichée (par exemple 48 px pour une pastille) et en WebP, au lieu de l'image d'origine (256 px).
- **Pourquoi** : pages plus légères sur les téléphones à connexion faible. Les images restent dans R2 ; le binding Images est déjà utilisé pour le PDF assemblé des annonces en images.
- **Coût** : 5 000 transformations uniques par mois gratuites, puis 0,50 $ par 1 000 ; une même transformation répétée dans le mois ne compte qu'une fois.
- **Hors sujet pour nous** : Hosted images (nos images sont dans R2), Stream et vidéos en direct (aucune vidéo dans le produit). Les vidéos ne serviraient que pour de futurs tutoriels (1 $ pour 1 000 minutes regardées, 5 $ par mois pour 1 000 minutes stockées).
- **Priorité** : basse.

### Domaine `aomakity.com` et emails Cloudflare
- À l'achat : onboarder le domaine, passer l'envoi de Brevo à Cloudflare Email Service (3 000 emails/mois inclus), Email Routing pour `contact@aomakity.com`, cookies même site (`api.aomakity.com`), ré-abonnement aux notifications de l'appareil. Voir `CLAUDE.md`.

## Produit
- **Chatbot « Pose une question sur cet AO »** (Vectorize + petit modèle, Entreprise, plafond de questions) : voir `CLAUDE.md`, section « Idée notée ».
- **Vectorize** pour « AO similaires », classement « Pour toi » par le sens, dédoublonnage entre sources.
- **Passage de Workers AI en paiement à l'usage** si le quota gratuit de 10 000 neurones/jour reste le goulot (à chiffrer avant).

- **« AO similaires » / recherche par le sens** : embeddings calculés dans le conteneur (modèle ouvert sur processeur, 0 neurone) + index Vectorize. Test du 01/10/2026 concluant ; reste à créer l'index, la route `/embed` du conteneur et l'affichage.
- **Plans de passation ARMP 2026** : lus en entier par le conteneur dès leur publication (modèle DGCMP). À surveiller : nouveaux formats de classeur.

## Sources
- **Telemo** : collecteur des vrais avis (1 avis le 01/10/2026), onglet « Année précédente » des plans, attributions, filtrer les lignes budgétaires, alerte « marché prévu qui te concerne ». Recompter dans quelques semaines.
- **DGCMP** : envoyer `docs/message-dgcmp.md` après vérification de l'adresse.
- **J360** : demander l'API/licence (source désactivée, bloquée par Anubis).
- **Guinée Baara** : revoir si le volume et la qualité des données augmentent (5 avis, 4 clôturés, contacts factices le 01/10/2026).

## Source à surveiller : Guinée Jobs (vérifiée le 01/10/2026)
`guineejobs.com/appels-doffres/` : portail d'emploi WordPress neuf (thème Jobster, articles de démonstration, créé en août 2026). La rubrique « Appels d'offres » (catégorie `job_category` 134) contient **0 annonce** ; le site entier n'a que 2 « jobs » (aucun appel d'offres). API REST ouverte et `robots.txt` permissif : si la rubrique se remplit, la collecte serait simple (`/wp-json/wp/v2/job?job_category=134`, même modèle que Le Travail 224 / Pub-Guinée). À retester dans quelques semaines ; tester depuis un worker avant de brancher.

## UNGM / UNICEF (02/10/2026) : abandonné

UNGM (`ungm.org`) répond sans anti-robot (liste via `POST /Public/Notice/Search`, jeton CSRF + filtre pays `[2378]` = Guinée : 43 avis ouverts, presque tous « Multiple destinations », donc surtout du bruit). Ses conditions interdisent tout usage commercial ou republication sans autorisation écrite (`registry@ungm.org`). Décision de Kevin : on ne demande rien et on ne construit pas. La page `unicef.org/wca/fr/topics/gavi-…` est derrière un anti-robot Cloudflare (non contourné). À reprendre seulement si une licence ou un flux officiel devient possible.

## Portail UE Funding & Tenders (02/10/2026) : écarté, à revérifier de temps en temps

API publique `POST https://api.tech.ec.europa.eu/search-api/prod/rest/search?apiKey=SEDIA&text=*&pageSize=30&pageNumber=1&sort=dateDesc` (formulaire `query` JSON + `languages`). Filtre exact sur la Guinée-Conakry : `{"bool":{"must":[{"terms":{"type":["0"]}},{"terms":{"status":["31094501","31094502"]}},{"terms":{"geographicalZones":["20000900"]}}]}}` (type 0 = marchés ; statuts 31094501 à venir, 31094502 ouvert, 31094503 clos). Résultat le 02/10/2026 : 6 avis en tout depuis 2021 pour la Guinée, aucun marché guinéen ouvert (les 2 ouverts sont des assistances techniques régionales à la CEDEAO). Les marchés de la délégation de l'UE à Conakry sont publiés ailleurs. Une recherche par mot (« Guinea ») ramène la Papouasie-Nouvelle-Guinée et la Guinée-Bissau : toujours filtrer par zone.
