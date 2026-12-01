# Mes CV, Paramètres du compte et envoi d'e-mails via Gmail — Conception

- **Date** : 2026-12-01
- **Statut** : conception validée section par section (brainstorming), en attente de relecture de ce document
- **Périmètre** : application React `douzcv-react/`, serveur `server/` (+ fonctions Vercel `api/`), base Supabase (projet `fmedtrjnzdwvhxxyxdjb`), authentification Clerk

## 1. Objectif

1. **Mes CV** : l'utilisateur enregistre le CV de l'éditeur dans une bibliothèque « Mes CV », puis l'éditeur est vidé. Il peut reprendre, dupliquer, renommer, supprimer ses CV, et choisir celui qui sert aux candidatures.
2. **Paramètres** : un clic sur le profil ouvre une page Paramètres (changer / définir le mot de passe, se déconnecter, connexion Gmail, effacement des données).
3. **E-mails** : l'utilisateur écrit et envoie ses e-mails de candidature **depuis douzCv**, avec son **propre Gmail**, CV et lettre joints en PDF, et retrouve l'historique de ses envois.

## 2. Décisions validées

| Sujet | Décision |
|---|---|
| Expéditeur des e-mails | Le Gmail de l'utilisateur (API Gmail) |
| Reprendre un CV enregistré puis « Enregistrer » | **Met à jour** ce CV ; « Dupliquer » crée une variante |
| Lettre de motivation | **Rangée avec le CV** (chaque CV enregistré a sa lettre) |
| Espace e-mails | 3ᵉ onglet **E-mails** dans Mes candidatures ; le bouton ✉ d'une offre ouvre la même fenêtre préremplie |
| Stockage de Mes CV | Table `cvs` existante + colonne `kind` (`draft` / `saved`) |
| Accès Gmail | Via **Clerk** (connexion Google avec l'autorisation `gmail.send`) ; aucun jeton Google stocké par douzCv |

## 3. Architecture et données

### 3.1 Base de données (une migration)

Fichier : `supabase/migrations/20261201090000_mes_cv_emails.sql`

**`public.cvs`**
- Nouvelle colonne `kind text not null default 'draft' check (kind in ('draft', 'saved'))`.
- `title` (existant) : nom du CV dans Mes CV.
- Index unique partiel : un seul brouillon par utilisateur — `create unique index cvs_one_draft_per_user on public.cvs (user_id) where kind = 'draft';`
- Contrainte : le CV des candidatures est un CV enregistré — `check (not is_application_cv or kind = 'saved')`.
- **Reprise des comptes existants** : avant d'ajouter la contrainte, chaque ligne `is_application_cv = true` passe en `kind = 'saved'` (titre « Mon CV » si vide). Les autres lignes restent `draft`. Au chargement suivant, l'application crée un brouillon vide pour les comptes qui n'en ont plus.

**`public.application_emails`** (existe déjà, canal `gmail_api`, statuts `sent`/`failed`, `gmail_message_id`)
- `application_id` devient **facultatif** (un « Nouvel e-mail » peut ne viser aucune candidature). La politique d'insertion vérifie l'appartenance de la candidature **seulement si** `application_id` est renseigné.
- Nouvelle colonne `cv_id uuid` (CV joint), clé étrangère composite `(cv_id, user_id) → cvs (id, user_id) on delete set null (cv_id)`, comme `applications`.
- Nouvelle colonne `attachments jsonb not null default '[]'` : liste `{ name, size }` des pièces jointes envoyées.

**`public.cover_letters`** : inchangée ; chaque CV enregistré a sa lettre via `cv_id` (déjà présent).

### 3.2 Photos et signatures (Storage)

À l'enregistrement d'un CV, la photo (`avatars/…`) et la signature (`signatures/…`) du brouillon sont **copiées** (`storage.from(bucket).copy`) vers un chemin propre au CV enregistré, **à plat** dans le dossier de l'utilisateur : `{userId}/cv-{cvId}-photo.{ext}` et `{userId}/cv-{cvId}-signature.{ext}` (l'effacement des données ne liste que le premier niveau du dossier). Vider ou modifier le brouillon ne supprime donc jamais l'image d'un CV enregistré. La suppression d'un CV enregistré supprime ses copies.

### 3.3 Front (React)

- **`models/cvStore.js`** : nouvel état `editingSavedCvId` (CV de Mes CV en cours de modification, ou `null`) ; action `clearDraftContent()` (vide `personalInfo`, `experiences`, `education`, `skills`, `languages`, `coverLetter`, **garde** `selectedTemplate`, `accentColor`, `fontFamily`, `spacing`) ; `applicationCv` devient `{ cvId, name, title, template, selectedAt }`.
- **`controllers/cloudSyncController.js`** : le chargement lit le CV `kind = 'draft'` (et non plus « le premier CV ») ; l'enregistrement automatique n'écrit que le brouillon ; `is_application_cv` n'est plus écrit par l'autosave.
- **Nouveau `controllers/savedCvController.js`** : `listSavedCvs`, `saveDraftAsCv` (créer ou mettre à jour selon `editingSavedCvId`, copie des images, lettre liée), `loadSavedCvIntoDraft`, `duplicateSavedCv`, `renameSavedCv`, `deleteSavedCv`, `setApplicationCv`.
- **Nouveau `controllers/gmailController.js`** (navigateur) : état de la connexion Gmail (compte Google Clerk + autorisation `gmail.send`), `connectGmail()` (`user.createExternalAccount` ou `externalAccount.reauthorize` avec `additionalScopes`), `sendEmail()` (appel `/api/mail/send`), puis enregistrement dans `application_emails`.
- **PDF d'un CV enregistré** : rendu hors écran du composant d'aperçu avec les données du CV (même moteur de pagination), puis `renderPreviewToPdfBlob` en qualité « e-mail » (`scale 1.5`, JPEG 0,85).

### 3.4 Serveur

- **Route `POST /api/mail/send`** (Express `server/routes/api.routes.js` + fonction Vercel `api/mail/send.js`) :
  1. Vérifie la session Clerk (`getClerkUserId`, déjà corrigé).
  2. Récupère le jeton Google de l'utilisateur via le SDK Clerk (`users.getUserOauthAccessToken(userId, 'google')`) et vérifie que l'autorisation `gmail.send` est présente.
  3. Construit le message MIME (UTF-8, objet encodé, corps texte + HTML simple, pièces jointes PDF en base64) — module pur `server/models/mimeMessage.model.js`, testable.
  4. Envoie via `POST https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media` (`Content-Type: message/rfc822`).
  5. Renvoie `{ id, threadId }` ou une erreur explicite (`GMAIL_NOT_CONNECTED`, `GMAIL_SCOPE_MISSING`, `GMAIL_QUOTA`, `PAYLOAD_TOO_LARGE`, `INVALID_RECIPIENT`).
- **Limite de taille** : Vercel refuse les requêtes > 4,5 Mo ; les pièces jointes (en base64) sont limitées à **3 Mo au total**, contrôlé côté navigateur et côté serveur.

### 3.5 Paramètres

Page `/parametres` (protégée) : carte du compte (photo, nom, e-mail Clerk) ; **Mot de passe** — `user.updatePassword({ currentPassword, newPassword })`, ou sans `currentPassword` si `user.passwordEnabled` est faux (compte Google : « Définir un mot de passe ») ; **Gmail** — adresse connectée, Connecter / Déconnecter ; **Se déconnecter** ; zone sensible **Effacer toutes mes données** (déplacée depuis le panneau actuel de `/connexion`).

## 4. Parcours et écrans

- **Navigation** : « Mes CV » ajouté au menu du haut et à la barre d'onglets mobile (5 onglets) ; le badge du profil mène à `/parametres` ; `/connexion` connecté redirige vers `/modeles`.
- **Éditeur** : bouton permanent « Enregistrer dans Mes CV » (ordinateur et mobile).
  - Nouveau CV → fenêtre « Nom du CV » préremplie (« CV – {poste} ») ; CV repris → mise à jour directe.
  - Refus si prénom/nom ou poste manquent (message clair).
  - Succès → message avec lien vers Mes CV, puis vidage du brouillon (contenu + lettre ; design conservé), `editingSavedCvId = null`.
  - Le brouillon n'est vidé **qu'après** confirmation du serveur.
- **Mes CV** (`/mes-cv`) : grille de cartes (miniature, nom, poste, modèle, date) ; actions Modifier, Dupliquer, Renommer, Supprimer (confirmation), Utiliser pour mes candidatures (badge). Si le brouillon contient des données non enregistrées, « Modifier » propose d'abord de l'enregistrer. État vide : « Créer mon premier CV ».
- **Mes candidatures** : verrou basé sur le CV choisi dans Mes CV ; « Changer de CV » ouvre la liste des CV enregistrés ; onglets **Offres · Suivi · E-mails**.
- **Fenêtre d'envoi** : De (Gmail connecté ou bouton « Connecter Gmail »), À, Objet, Message (préremplis depuis l'offre et la lettre), pièces jointes (PDF du CV choisi et de sa lettre, cases à cocher, poids affiché), Envoyer. Succès → historique + candidature « Candidature envoyée ».

## 5. Erreurs et cas limites

- Gmail non connecté / autorisation retirée → bouton « Connecter Gmail » à la place d'« Envoyer », message clair côté serveur.
- Pièces jointes > 3 Mo → envoi bloqué, message explicite.
- Destinataire invalide → bloqué avant l'envoi.
- Quota Gmail (≈ 500 envois/jour) → message explicite.
- Suppression d'un CV lié à des candidatures / e-mails → confirmation ; liens mis à `null` par la base.
- Suppression du CV des candidatures → espace Candidatures reverrouillé.
- Coupure réseau pendant l'enregistrement → brouillon conservé, erreur affichée, nouvel essai possible.
- Anciens comptes → migration décrite en 3.1.

## 6. Tests et vérification

- `node --test` : construction MIME (accents, objet encodé, pièces jointes base64, frontières), refus sans session, refus sans Gmail, limite de taille.
- Migration testée sur une **branche Supabase** avant application au projet ; conseillers sécurité/performances Supabase sans nouvelle alerte.
- Navigateur (ordinateur + mobile) : enregistrer → vidage → reprise → mise à jour → duplication → suppression ; CV des candidatures ; Paramètres (mot de passe, déconnexion) ; **envoi réel** d'un e-mail de test vers l'adresse de l'utilisateur, avec CV et lettre joints.
- `npm run build` sans erreur.

## 7. Hors périmètre

Lecture des e-mails reçus ; envois programmés et relances automatiques ; pièces jointes autres que CV et lettre ; autres messageries (Outlook, Yahoo) ; vérification officielle de l'application par Google (démarche administrative, nécessaire au-delà de 100 utilisateurs).

## 8. Prérequis côté propriétaire du projet

1. **Google Cloud** : créer un projet, activer l'**API Gmail**, configurer l'écran de consentement OAuth (type « Externe », autorisation `https://www.googleapis.com/auth/gmail.send`, utilisateurs de test), créer des identifiants **OAuth « Application Web »** avec l'URI de redirection fournie par Clerk.
2. **Clerk** : SSO → Google → **identifiants personnalisés** (Client ID / Client Secret ci-dessus), ajouter l'autorisation `gmail.send`.
3. Aucune nouvelle variable d'environnement côté douzCv (le jeton Google est obtenu via `CLERK_SECRET_KEY`, déjà configurée).
