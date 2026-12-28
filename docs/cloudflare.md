# Site public sur Cloudflare (en parallèle de Vercel)

Le site public (page d'accueil, application, jeu, API `/api/gemini`, `/api/jobs`, `/api/mail/send`)
peut tourner sur Cloudflare Workers. Vercel reste en ligne tant que la bascule n'est pas décidée.
L'Administration (douzcv-admin) reste sur Vercel.

Fichiers :
- `wrangler.jsonc` : réglages du Worker (fichiers du site dans `douzcv-react/dist`).
- `cloudflare/worker.js` : l'API (mêmes contrôleurs que Vercel, dossier `server/`) et le renvoi vers l'application.
- `cloudflare/_headers`, `cloudflare/_redirects` : sécurité, cache et redirections (copies de `vercel.json`).

## Mise en ligne (une seule fois)

1. Se connecter sur dash.cloudflare.com → **Workers & Pages** → **Create application** → **GitHub**
   → choisir le dépôt `Generateur_cv`.
2. Réglages :
   - Nom du Worker : `douzcv` (obligatoire : le même que dans `wrangler.jsonc`, sinon la construction échoue)
   - Build command : `npm run build:cloudflare`
   - Deploy command : `npx wrangler deploy`
   - Root directory : laisser vide (racine du dépôt)
3. **Build variables and secrets** (lues pendant la construction, mêmes valeurs que sur Vercel) :
   `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
4. **Save and Deploy**. Le site répond à `https://douzcv.<votre-sous-domaine>.workers.dev`.
   Chaque envoi sur `main` le redéploie, comme Vercel.
5. Dans le Worker : Settings → **Variables and Secrets**, de type **Secret** (une simple variable serait
   effacée au déploiement suivant), mêmes valeurs que sur Vercel :
   `CLERK_SECRET_KEY`, `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`
6. Forfait gratuit : 10 ms de calcul par appel, la recherche d'offres le dépasse (erreur 503). Elle est donc
   confiée à Vercel par `JOBS_ORIGIN` (`wrangler.jsonc`). Avant de vendre ou de couper Vercel : passer à
   **Workers Paid** (5 $/mois), puis retirer `JOBS_ORIGIN`. « Chaque matin » (`/api/matin`) passe aussi
   par là : ajouter alors son contrôleur à `API` dans `cloudflare/worker.js`.

## Avant de couper Vercel

- Se connecter, créer un CV, exporter, chercher des offres, envoyer un e-mail depuis l'adresse Cloudflare.
- Domaine personnalisé : Settings → Domains & Routes du Worker. Ajouter ensuite la variable `SITE_URL` sur Vercel
  (ex. `https://douzcv.app`) : c'est l'adresse des boutons dans les e-mails du matin (`server/config/site.js`).
- Paiements : leurs adresses de retour (webhooks) devront viser l'adresse Cloudflare définitive.

## Tester en local

```
npm run build:cloudflare
npx wrangler dev
```
