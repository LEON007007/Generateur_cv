# Offres recommandées, suivi des candidatures et envoi d'emails — Plan

> **Mise à jour (30/11/2026, soir) : version simplifiée à la demande du propriétaire.**
> Sources : JobInfoCamer, Emploi.cm, Offre-emploi.cm (lecture avec `cheerio`) ; Remotive retiré.
> Interface : onglet « Offres » (mot-clé + période 24 h / 7 j / 21 j / 30 j, tri selon le CV, étiquette « Pour vous », ✉, Suivre)
> et onglet « Suivi de mes candidatures » (statut, ✉, lien, retirer). Retirés : score affiché, filtres avancés, CSV,
> ajout manuel, analyse IA, relances, notes, fenêtre de rédaction (✉ ouvre directement Gmail, prérempli).

**Objectif :** L'espace « Mes candidatures » propose les offres d'emploi scrapées qui correspondent au CV de l'utilisateur, filtrables sur 24 h / 7 j / 21 j / 30 j. L'utilisateur peut les suivre dans une interface « Suivi de mes candidatures » (qui remplace le Kanban) et écrire au recruteur depuis son compte Gmail quand l'offre contient un email.

## 1. Brainstorming

### Ce que dit la source (JobInfoCamer, vérifié le 30/11/2026)
- La **liste** (accueil, recherche) donne : titre, entreprise, ville, contrat, lien. **Pas de date.**
- La **page de l'offre** donne : `Posté : 26-11-2026`, employeur, lieu, type d'emploi, `Date expiration`, description complète et **souvent un email de recrutement** (`recrutement@…`, `jobs@…`). On écarte les adresses du site lui-même (`aide@jobinfocamer.com`).
- Le scraper actuel **invente les dates** (+1 jour par ligne). Un filtre « 24 h » serait donc faux : il faut lire la vraie date sur chaque page d'offre.
- Remotive (télétravail) fournit de vraies dates ; les emails y sont rares.

### Idées retenues
| Besoin | Solution |
|---|---|
| Offres adaptées au CV | Score de compatibilité 0-100 % calculé à partir du titre, des compétences, des expériences et des formations du CV, comparés au titre et à la description de l'offre. Recherche lancée par défaut avec le titre du CV. Tri par compatibilité. |
| Vraies dates + emails | Le scraper lit chaque page d'offre (en parallèle, avec un délai maximal). Les détails sont mis en cache dans la table `job_offers` : une offre déjà connue n'est plus retéléchargée. |
| Filtres | 24 dernières heures, 7, 21 et 30 derniers jours, appliqués sur la vraie date de publication. |
| Offres avec email | Icône ✉ dans le tableau ; un clic ouvre la rédaction du mail. |
| Suivi | Nouvelle vue « Suivi de mes candidatures » : tableau des offres suivies avec statut, date de candidature, emails envoyés, relance prévue et notes. Le Kanban est supprimé. |
| Envoi depuis Gmail | **Phase 1 (maintenant) :** rédaction dans douzCv, puis ouverture de la fenêtre de rédaction Gmail du compte de l'utilisateur, déjà remplie (destinataire, objet, message). L'envoi est enregistré dans l'historique. **Phase 2 :** envoi direct par l'API Gmail avec le CV en pièce jointe (voir § 4). |
| Base de données | Offres partagées (`job_offers`), candidatures liées à une offre, historique des emails (`application_emails`). |

### Écartés
- Navigateur sans interface (Puppeteer) côté serveur : trop lourd pour Vercel.
- Analyse IA de chaque offre pour le classement : trop coûteuse (quota Gemini). L'analyse IA reste disponible à la demande sur une offre suivie.
- Envoi par un serveur SMTP de douzCv : le message ne partirait pas du Gmail de l'utilisateur, et il y a un risque de spam.

## 2. Base de données (migration `job_offers_tracking_emails`)

- **`job_offers`** (catalogue partagé, lecture pour tout utilisateur connecté, écriture uniquement par le serveur avec la clé secrète Supabase) : `id` (ex. `jic_45058`), `source`, `url` (unique), `title`, `company`, `city`, `country`, `contract_type`, `description`, `contact_emails text[]`, `published_at date`, `expires_at date`, `details_fetched_at`, `first_seen_at`, `last_seen_at`. Index sur `published_at`.
- **`applications`** (ajouts) : `job_offer_id` → `job_offers`, `contact_email`, `applied_at`, `next_follow_up_at`, `notes`.
- **`application_emails`** (privé, RLS par utilisateur) : `application_id`, `to_email`, `subject`, `body`, `channel` (`gmail_compose`, `gmail_api`, `mailto`), `status` (`opened`, `sent`, `failed`), `gmail_message_id`, `created_at`, `sent_at`.

## 3. Phases

1. **Base de données** : migration, RLS, index ; vérification par les advisors Supabase.
2. **Scraper** : vraies dates, détails, emails ; cache dans `job_offers` (si `SUPABASE_SECRET_KEY` est présente, sinon cache mémoire) ; filtre `days` = 1/7/21/30.
3. **Recommandations** : `jobMatchController` (score CV ↔ offre), recherche par défaut avec le titre du CV, tri par compatibilité, filtres.
4. **Interface** : onglets « Offres pour moi » / « Suivi de mes candidatures » ; tableau avec compatibilité, icône ✉, bouton « Suivre » ; suivi en tableau avec statuts, emails et relances.
5. **Emails (phase 1)** : fenêtre de rédaction (destinataire prérempli avec l'email de l'offre, objet « Candidature au poste de… », message tiré de la lettre de motivation) puis ouverture de Gmail ; historique dans `application_emails` ; bouton « Marquer comme envoyé ».
6. **Vérifications** : build, appel réel de `/api/jobs`, rendu dans le navigateur.

## 4. Phase 2 — envoi direct par l'API Gmail (à configurer par le propriétaire)

Nécessaire pour envoyer sans quitter douzCv, avec le CV en PDF joint :
1. **Google Cloud Console** : créer un projet, activer **Gmail API**, configurer l'**écran de consentement OAuth** (type Externe, mode Test, ajouter les adresses des testeurs), créer un **ID client OAuth « Application Web »**.
2. **Clerk → Configure → SSO connections → Google** : activer **Use custom credentials**, coller l'ID et le secret du client Google, ajouter l'URI de redirection donnée par Clerk dans Google Cloud, et ajouter le scope `https://www.googleapis.com/auth/gmail.send`.
3. **Serveur** : route `/api/emails/send` qui vérifie le jeton Clerk, récupère le jeton Google de l'utilisateur (`clerkClient.users.getUserOauthAccessToken(userId, 'google')`), construit le message (MIME + PDF) et appelle `gmail.users.messages.send`.
4. **Production** : `gmail.send` est un scope « sensible ». Google impose une vérification de l'application avant de l'ouvrir à tous ; en mode Test, l'accès est limité aux testeurs déclarés.

## 5. Ce que le propriétaire doit fournir

- `SUPABASE_SECRET_KEY` (Supabase → Project Settings → API Keys → Secret key, `sb_secret_…`) dans le `.env` à la racine : permet au serveur d'enregistrer les offres dans `job_offers`. Sans elle, les offres fonctionnent mais ne sont pas gardées en base.
- Pour la phase 2 : les étapes du § 4.
