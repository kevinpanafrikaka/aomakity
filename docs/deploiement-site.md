# Mise en ligne du site par Cloudflare (Workers Builds)

Depuis le 27/12/2026, Cloudflare lit le dépôt GitHub et met en ligne les trois workers du site à chaque fusion sur `master`
qui touche `frontend/`. GitHub Actions (`deploy.yml`) ne déploie plus que les workers de `workers/`.

Réglages, identiques sur les trois workers sauf les deux commandes (tableau de bord : worker → Settings → Builds) :

- Git branch : `master` ; constructions des autres branches : désactivées
- Root directory : `frontend`
- Build watch paths : `frontend/*`
- Variables de construction : `VITE_API_URL` = `https://api.aomakity.com`, `VITE_GOOGLE_CLIENT_ID` = identifiant du client Google

| Worker | Build command | Deploy command |
|---|---|---|
| `frontend` (app) | `pnpm install --frozen-lockfile && pnpm run build` | `npx wrangler deploy` |
| `site` | `pnpm install --frozen-lockfile && pnpm run build:site` | `npx wrangler deploy -c wrangler.site.toml` |
| `admin` | `pnpm install --frozen-lockfile && pnpm run build:admin` | `npx wrangler deploy -c wrangler.admin.toml` |

Si une variable manque ou est mal copiée, `vite.config.ts` arrête la construction : la version en ligne ne change pas.
