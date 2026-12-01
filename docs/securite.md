# Rapport de sécurité — DouzCV

Audit réalisé le 1er décembre 2026 sur le code, la configuration, les dépendances, l'historique Git (57 commits) et la base Supabase.
Les attaques ont été menées **uniquement en local** (serveur de développement, tests automatiques). La base Supabase, qui est celle de production, a seulement été **lue** dans des transactions annulées : rien n'y a été écrit.

## 1. Les 27 points

| # | Point | Statut | Détail |
|---|---|---|---|
| 1 | Secrets dans l'historique Git | OK | Aucune clé, aucun mot de passe ni jeton dans les 57 commits (seulement des exemples `xxx`). |
| 2 | Clés fuitées à révoquer | À faire par moi | Aucune dans le dépôt. Par prudence, régénérer le *secret client Google OAuth*, montré en partie dans une capture d'écran pendant la configuration de Gmail. |
| 3 | Pas de clé en dur dans le code | OK | Toutes les clés sont lues dans `process.env` / `import.meta.env`. |
| 4 | Secrets en variables d'environnement | Corrigé | `.env` ignoré par Git, `.env.example` sans vraies valeurs ; ajout de `ALLOWED_ORIGINS`. |
| 5 | Prix calculés côté serveur | N/A | Aucun paiement dans l'application. |
| 6 | Paiement revérifié (webhook signé) | N/A | Aucun paiement. |
| 7 | Validation des entrées côté serveur | Corrigé | Longueurs maximales, types et listes blanches sur `/api/gemini`, `/api/mail/send` et `/api/jobs`. |
| 8 | Pas de faille XSS | Corrigé | Le HTML des CV (résumé, expériences) est nettoyé par DOMPurify dans les 12 modèles et l'export Word. |
| 9 | Requêtes SQL paramétrées | OK | Accès à la base via le client Supabase (requêtes paramétrées), aucune requête SQL construite à la main. |
| 10 | Fichiers envoyés : type, taille, stockage | Corrigé (en partie) | Photos et signatures : stockage privé, 2 Mo et 1 Mo max, images seulement. Pièces jointes des e-mails : PDF uniquement (vérifié sur le contenu). Reste : retirer le SVG des signatures (voir § 3). |
| 11 | Mot de passe oublié à usage unique | OK (Clerk) | Géré par Clerk : code à usage unique qui expire. |
| 12 | Authentification et droits par utilisateur | OK | Jeton Clerk vérifié côté serveur ; règles RLS Supabase sur chaque table. Testé : un pirate connecté voit 0 donnée des autres. |
| 13 | Mots de passe hachés | OK (Clerk) | Clerk stocke les mots de passe hachés (bcrypt) ; l'application n'en voit jamais. |
| 14 | Routes admin protégées | N/A | Pas d'espace administrateur. |
| 15 | Cookies HttpOnly / Secure / SameSite | OK (Clerk) | L'application ne crée aucun cookie ; ceux de Clerk sont Secure et SameSite=Lax. |
| 16 | Protection CSRF | OK | L'API exige un jeton dans l'en-tête `Authorization`, qu'un autre site ne peut pas envoyer à votre place. |
| 17 | HTTPS + HSTS | Corrigé | Vercel force le HTTPS ; ajout de l'en-tête HSTS (2 ans). |
| 18 | En-têtes de sécurité | Corrigé | `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP de base appliquée. La CSP complète est en mode observation (voir § 4). |
| 19 | CORS limité | Corrigé | `/api/jobs` répondait à `*` : désormais seuls le domaine de l'app, `ALLOWED_ORIGINS` et localhost (en développement) sont acceptés. |
| 20 | Limite de requêtes | Corrigé | IA 40/min par compte, e-mails 10 par 10 min, recherches 20/min par IP. Connexion et inscription : protégées par Clerk. |
| 21 | Pas de trace technique pour l'utilisateur | Corrigé | Les erreurs imprévues renvoient un message générique ; le détail reste dans les logs. |
| 22 | Dépendances sans vulnérabilité | Corrigé (en partie) | Serveur : 0 vulnérabilité. Front : React Router mis à jour (faille haute) ; restent 2 failles faibles dans l'éditeur de texte (Quill), sans correctif compatible pour l'instant. |
| 23 | Paquets inutilisés | OK | Chaque dépendance est utilisée. |
| 24 | Fichiers sensibles exposés | OK | Testé : `.env`, `.git`, code serveur et migrations inaccessibles ; le build ne contient aucun secret. |
| 25 | Journal des activités sensibles | Corrigé | Logs `security` (accès refusés, limites atteintes, pièces jointes refusées, e-mails envoyés) sans contenu ni secret ; connexions visibles dans le tableau de bord Clerk. |
| 26 | Attaque simulée | Fait | Voir § 2. |
| 27 | Rapport | Fait | Ce document. |

## 2. Failles trouvées et corrections

| Gravité | Faille | Correction |
|---|---|---|
| Haute | **XSS** : le résumé et les descriptions des CV étaient affichés en HTML brut ; un CV importé ou un texte d'IA piégé pouvait exécuter du code. | Nettoyage DOMPurify (`src/models/safeHtml.js`) ; balises de mise en forme seulement. |
| Haute | **Abus de l'API** : aucune limite de requêtes ; un compte pouvait vider le quota Gemini ou envoyer du spam via son Gmail. | Limites par compte et par IP, taille maximale des textes. |
| Haute | **Dépendances** : React Router (XSS, pollution de prototype) et body-parser (déni de service). | Mises à jour. |
| Moyenne | **CORS `*`** sur `/api/jobs` : n'importe quel site pouvait utiliser votre serveur pour lire les sites d'offres. | CORS limité à vos domaines. |
| Moyenne | **Pièces jointes** : tout type de fichier accepté (un `.exe` renommé passait). | PDF uniquement, vérifiés sur leur contenu, 3 au maximum. |
| Moyenne | **En-têtes manquants** : l'app pouvait être intégrée dans une iframe (clickjacking) ; pas de HSTS. | En-têtes ajoutés dans `vercel.json`. |
| Faible | **Messages d'erreur** : les erreurs imprévues renvoyaient leur message technique au navigateur. | Message générique. |
| Faible | **Signatures en SVG** acceptées (un SVG peut contenir du script). | À valider avec vous (changement de base). |
| Faible | Fonction `rls_auto_enable` exécutable par tous via l'API Supabase (signalée par Supabase). | À valider avec vous (changement de base). |

**Attaques rejouées après correction :**
- **Tests automatiques :** 16 attaques automatisées, toutes bloquées (`npm run test:server`, 29 tests au vert).
- **Serveur local :** domaine pirate refusé (403), IA et e-mail sans compte refusés (401), faux jeton refusé, JSON piégé refusé (400), rafale de 23 recherches bloquée après 20 (429), aucun fichier sensible accessible.
- **XSS :** 6 charges piégées (`onerror`, `<script>`, `javascript:`, SVG, iframe, `onmouseover`) testées dans le navigateur : 0 exécution, la mise en forme normale est conservée.
- **Base Supabase, en lecture seule :** un visiteur anonyme n'a aucun accès ; un pirate connecté voit 0 CV, 0 lettre, 0 e-mail, 0 candidature et 0 fichier des autres.
- **Prix et paiements :** N/A, l'application n'a aucun paiement.

## 3. Changements de base de données à valider

Ces deux corrections touchent la base de production : elles ne sont pas appliquées sans votre accord.
1. Retirer `image/svg+xml` des types acceptés pour les signatures (le dessin de signature produit un PNG).
2. Retirer le droit d'exécuter `public.rls_auto_enable()` aux rôles `anon` et `authenticated` (c'est un déclencheur interne, il n'a pas à être appelé depuis l'API).

## 4. Ce que vous devez faire vous-même

1. **Vercel → Settings → Environment Variables** : ajouter `ALLOWED_ORIGINS` avec votre domaine (par ex. `https://douzcv.com`) si vous en utilisez un autre que celui de Vercel.
2. **Google Cloud → Identifiants** : régénérer le secret client OAuth, puis le recopier dans Clerk (*Configure → SSO connections → Google*).
3. **Vercel → Firewall** : ajouter une règle *Rate Limiting* sur `/api/*` (par ex. 100 requêtes/min par IP). Elle complète les limites du code, qui sont propres à chaque instance du serveur.
4. **CSP complète** : après une semaine sans erreur « Content-Security-Policy » dans la console du navigateur, renommer l'en-tête `Content-Security-Policy-Report-Only` en `Content-Security-Policy` dans `vercel.json`.
5. **Clerk → Attack protection** : vérifier que la protection contre le bourrage d'identifiants et le verrouillage après échecs répétés sont activés.
6. **Quill** : surveiller la sortie d'un correctif pour `react-quill-new` (2 failles faibles).
