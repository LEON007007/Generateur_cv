# Collecte des offres d'emploi — mise en route

Phase 1 du projet « Mes candidatures » (voir `docs/superpowers/plans/2026-11-30-mes-candidatures-refonte.md`).

## Ce qui fonctionne déjà, sans rien configurer

- `/api/jobs?period=24h|7d|21d` renvoie les offres avec leur **vraie date de publication**, le nombre d'offres par période, et pour chaque offre : e-mail du recruteur, mobile / WhatsApp, lien de candidature, date limite, canal (`email`, `whatsapp`, `site`).
- Sans Supabase, l'API **collecte en direct** (≈ 3 s au premier appel, puis cache 30 min). Elle lit une seule page de CameroonDesks : environ 45 offres sur 21 jours.
- Avec Supabase et le robot horaire, l'API lit la base : environ 120 offres sur 21 jours, réponses quasi instantanées.

## Sources

| Source | Accès | Règles respectées |
|---|---|---|
| CameroonDesks | Flux RSS (texte complet, catégories `jobs` / `stage(s)`) | `robots.txt` : flux autorisés |
| JobInfoCamer | Flux RSS `/rss/all/` + tableau « récentes » de l'accueil + page de l'offre pour le contact | `robots.txt` : aucune interdiction |
| Remotive | API publique (télétravail) | 4 appels par jour maximum |

Le robot s'identifie (`douzCvBot/1.0`), attend 2 s entre deux pages d'un même site et n'ouvre que les pages des **nouvelles** offres.

## Activer Supabase (une fois)

1. Créer un projet sur [supabase.com](https://supabase.com) (palier gratuit).
2. Dans **SQL Editor**, exécuter le fichier `supabase/migrations/20261130120000_job_offers.sql` (table `job_offers`, RLS activée : lecture publique, aucune écriture publique).
3. Dans **Settings → API Keys**, récupérer :
   - l'URL du projet → `SUPABASE_URL` ;
   - la clé publique `sb_publishable_…` → `SUPABASE_PUBLISHABLE_KEY` ;
   - la clé secrète `sb_secret_…` → `SUPABASE_SECRET_KEY` (**robot uniquement**).
4. En local : copier `.env.example` en `.env` à la racine et remplir ces valeurs.
5. Sur Vercel : ajouter `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` dans les variables d'environnement du projet (pas la clé secrète : l'API n'en a pas besoin).

## Activer le robot horaire (GitHub Actions)

1. Dans le dépôt GitHub : **Settings → Secrets and variables → Actions → New repository secret** :
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY`
   - `GEMINI_API_KEY` (facultatif : extraction IA des contacts, 8 annonces maximum par passage)
2. Le fichier `.github/workflows/collect-jobs.yml` lance la collecte **toutes les heures** (à la 17e minute). Lancement manuel : onglet **Actions → Collecte des offres d'emploi → Run workflow**.
3. GitHub suspend les tâches planifiées d'un dépôt sans activité pendant 60 jours : un commit ou un lancement manuel les réactive.

## Commandes utiles

```bash
npm run jobs:collect:dry     # collecte et résumé, sans rien enregistrer
npm run jobs:collect         # collecte et enregistrement dans Supabase
npm run test:jobs            # tests de l'extraction (e-mails, WhatsApp, dates limites…)
```

Exemple de résumé (30/11/2026) : `119 offres · 57 avec e-mail · 7 avec WhatsApp · 72 avec date limite`.
