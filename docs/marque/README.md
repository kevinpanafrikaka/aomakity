# Visuels de marque fournis par Kevin (29/12/2026)

Fichiers d'origine, à ne pas modifier (ni recadrage, ni retouche, ni redessin) :
- `logo-blanc-transparent.png` (2099 × 480, fond transparent) : logo blanc, globe argenté, pour les fonds sombres.
- `logo-noir-transparent.png` (2099 × 480, fond transparent) : logo noir, pour les fonds clairs.
- `logo-fond-sombre.jpeg` (2099 × 480) : logo blanc sur fond vert très sombre (#141E16).
- `logo-fond-clair.jpeg` (2099 × 480) : logo noir sur fond blanc.
- `icone-app.jpeg` (335 × 327) : globe seul sur fond sombre (première version, non utilisée).
- `icone-carree-1024.jpeg` (1024 × 1024) : icône de l'application, globe sur fond vert très sombre.

Copies réduites utilisées par le site (mêmes proportions, 700 × 160, PNG transparent) :
- `frontend/public/brand/logo-blanc.png` ← `logo-blanc-transparent.png` (fonds sombres : menu du site, pied de page, espace émetteur, thème sombre, photos).
- `frontend/public/brand/logo-sombre.png` ← `logo-noir-transparent.png` (fonds clairs).

Les versions JPEG à fond plein (`logo-fond-*.jpeg`) restent pour mémoire ; le site ne les utilise pas.

Icônes de l'application (29/12/2026), toutes réduites de `icone-carree-1024.jpeg`, sans recadrage ni retouche :
- `frontend/public/favicon.ico` (16, 32 et 48 px), `favicon-16.png`, `favicon-32.png` : onglet du navigateur.
- `frontend/public/icons/apple-touch-icon.png` (180 px) : écran d'accueil de l'iPhone.
- `frontend/public/icons/icon-192.png`, `icon-512.png` : application installée (manifest, `purpose: any`).

Pas d'icône « maskable » : le globe occupe environ 83 % de la largeur et dépasse la zone sûre (80 %)
qu'Android peut découper en rond. Android affiche donc l'icône entière dans un cadre, sans la découper.
`icons/badge-96.png` (silhouette blanche des notifications Android) n'est pas changé : il doit être monochrome.
