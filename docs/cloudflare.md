# Site public sur Cloudflare (en parallèle de Vercel)

Le site public (page d'accueil, application, jeu, API `/api/gemini`, `/api/jobs`, `/api/mail/send`)
peut tourner sur Cloudflare Workers. Vercel reste en ligne tant que la bascule n'est pas décidée.
L'Administration (douzcv-admin) reste sur Vercel.

Fichiers :
- `wrangler.jsonc` : réglages du Worker (fichiers du site dans `douzcv-react/dist`).
- `cloudflare/worker.js` : l'API (mêmes contrôleurs que Vercel, dossier `server/`) et le renvoi vers l'application.
- `cloudflare/_headers`, `cloudflare/_redirects` : sécurité, cache et redirections (copies de `vercel.json`).

## Mise en ligne (une seule fois)

1. Créer un compte sur dash.cloudflare.com, puis passer au forfait **Workers Paid** (5 $/mois).
   Le forfait gratuit limite le calcul à 10 ms par appel : la recherche d'offres le dépasserait.
2. Workers & Pages → Create → **Import a repository** → choisir le dépôt GitHub `Generateur_cv`.
3. Réglages de construction :
   - Build command : `npm run build:cloudflare`
   - Deploy command : `npx wrangler deploy`
   - Root directory : laisser vide (racine du dépôt)
4. **Build variables** (lues pendant la construction, mêmes valeurs que sur Vercel) :
   `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
5. Settings → **Variables and Secrets** du Worker (type « Secret », mêmes valeurs que sur Vercel) :
   `CLERK_SECRET_KEY`, `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`
6. Lancer le déploiement. Le site répond à `https://douzcv.<votre-sous-domaine>.workers.dev`.
   Chaque envoi sur `main` le redéploie, comme Vercel.

## Avant de couper Vercel

- Se connecter, créer un CV, exporter, chercher des offres, envoyer un e-mail depuis l'adresse Cloudflare.
- Domaine personnalisé : Settings → Domains & Routes du Worker.
- Paiements : leurs adresses de retour (webhooks) devront viser l'adresse Cloudflare définitive.

## Tester en local

```
npm run build:cloudflare
npx wrangler dev
```
