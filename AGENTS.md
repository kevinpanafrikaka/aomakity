# Skills design — frontend AOMakity

Équipe de skills utilisée pour construire le frontend (React + Vite + React Router,
déploiement Cloudflare Pages). Décidé avec Kevin le 26/09/2026.

## Fondations

- **`ui-ux-pro-max`** — base du design system initiale (palettes, typographie, layout).
  **Remplacée le 26/09/2026** : Kevin a demandé d'appliquer le même design que
  https://portfolio.efficienceglobale.workers.dev/ (son propre site) plutôt que la palette
  sombre Forest Graphite/Acid Mint construite initialement. Palette actuelle (extraite du
  CSS compilé du site de référence) :
  - Fond : `#FFFFFF`
  - Texte principal (`--color-ink`) : `#1F2A22`
  - Texte secondaire (`--color-ink-soft`) : `#55654F`
  - Accent (`--color-lime`) : `#7CB342`
  - Bordures (`--color-line`) : `#E7ECE3`
  - Fond sombre du hero (`--color-dark`) : `#26362A`
  - Polices : Fraunces (titres, serif) + Source Sans 3 (texte, sans-serif)
  - Hero en photo plein cadre avec voile sombre en dégradé (pas d'illustration abstraite)

## Polish / révision (une fois les écrans construits)

- **`impeccable`** — conception, refonte, critique ou audit d'une interface (hiérarchie
  visuelle, accessibilité, formulaires, états d'erreur, responsive).
- **`emil-design-eng`** — philosophie de polish UI (détails invisibles qui font la
  différence) pour la passe finale.

## Animation

- **`animate`** — construit une animation précise à la demande (transition liste → détail,
  feedback "sauvegardé en favori", états de chargement). Utilisé au fil de l'eau, pas en
  amont.
- **`find-animation-opportunities`** — scan en lecture seule une fois un écran construit,
  pour repérer ce qui mérite du mouvement (et éviter la sur-animation).
- **`improve-animations`** — audit plus large du code d'animation existant, en polish
  tardif une fois qu'il y a du volume.
- **`animation-vocabulary`** — glossaire de secours pour nommer un effet précis.

Philosophie retenue : AOMakity est un outil B2B sérieux (appels d'offres, argent, documents
officiels) — l'animation communique un état (chargement, succès, erreur), elle ne divertit
pas. Rester sobre par défaut.

## Mobile

- **`mobile-native`** — ajustements pour qu'un site web se sente natif sur téléphone
  (essentiel : l'audience AOMakity est majoritairement mobile).

## Composants

- **`ask-sonner`** — notifications toast (nouvel AO, alerte, confirmation d'action).

## Data / dashboard admin

- **`dataviz`** — graphiques et tableaux de bord (écran admin santé/stats en §14 de la
  structure du frontend).
