# Plan d'implémentation — Mes CV, Paramètres et envoi d'e-mails via Gmail

- **Date** : 2026-12-01
- **Conception approuvée** : [`docs/superpowers/specs/2026-12-01-mes-cv-parametres-emails-design.md`](../specs/2026-12-01-mes-cv-parametres-emails-design.md)
- **Branche de travail** : `feat/mes-cv-parametres-emails` (fusion dans `main` après vérification complète)

## Objectif

Livrer les trois fonctionnalités de la conception : bibliothèque **Mes CV** (enregistrer, vider l'éditeur, reprendre, dupliquer, renommer, supprimer, choisir le CV des candidatures), page **Paramètres** (mot de passe, déconnexion, Gmail, effacement des données) et **envoi d'e-mails** depuis le Gmail de l'utilisateur avec CV et lettre en PDF.

## Hors périmètre

Boîte de réception, envois programmés/relances, pièces jointes autres que CV et lettre, autres messageries, vérification officielle Google (voir conception § 7).

## Hypothèses et dépendances

- Supabase : projet `fmedtrjnzdwvhxxyxdjb`, accès via le serveur MCP Supabase (branches, migrations, SQL, conseillers).
- Clerk : `@clerk/backend` 3.34 (`createClerkClient().users.getUserOauthAccessToken(userId, 'google')` → `{ data: [{ token, scopes }] }`) et `@clerk/react` 6.19 (`user.createExternalAccount({ strategy: 'oauth_google', redirectUrl, additionalScopes })`, `externalAccount.reauthorize({ additionalScopes, redirectUrl })`, `user.updatePassword({ newPassword, currentPassword? })`, `user.passwordEnabled`).
- **Tâches 13 et 17** (envoi réel) nécessitent la configuration Google Cloud + Clerk par le propriétaire (guide produit en tâche 16). Les tâches 1 à 15 peuvent être faites et vérifiées avant.
- Constante : `GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send'`.
- Limite pièces jointes : **3 Mo** cumulés (limite Vercel de 4,5 Mo par requête, encodage base64 +33 %).

## Stratégie de vérification

| Niveau | Commande / méthode |
|---|---|
| Tests serveur | `npm run test:server` (racine) — `node --test` |
| Build | `npm run build` (racine) |
| Base de données | Branche Supabase : migration + requêtes de contrôle ; `get_advisors` (security, performance) |
| Navigateur | Serveur de dev (`douzcv-dev`), session réelle de l'utilisateur pour les parcours connectés ; formats 390×844 et 1440×900 |
| Bout en bout | Envoi réel d'un e-mail de test vers l'adresse du propriétaire (après tâche 16) |

---

## Phase A — Données et synchronisation

### Tâche 1 — Migration `kind`, CV des candidatures et historique d'e-mails

- **Fichier** : `supabase/migrations/20261201090000_mes_cv_emails.sql` (nouveau)
- **But** : distinguer brouillon et CV enregistrés ; autoriser un e-mail sans candidature ; tracer le CV et les pièces jointes envoyés.
- **Détail** (dans cet ordre) :
  ```sql
  alter table public.cvs add column kind text not null default 'draft'
    check (kind in ('draft', 'saved'));
  -- Comptes existants : le CV des candidatures devient un CV enregistré.
  update public.cvs set kind = 'saved', title = coalesce(nullif(trim(title), ''), 'Mon CV')
    where is_application_cv;
  -- Doublons éventuels de brouillons : on garde le plus ancien.
  update public.cvs c set kind = 'saved' where kind = 'draft' and exists (
    select 1 from public.cvs o where o.user_id = c.user_id and o.kind = 'draft' and o.created_at < c.created_at);
  create unique index cvs_one_draft_per_user on public.cvs (user_id) where kind = 'draft';
  alter table public.cvs add constraint cvs_application_cv_is_saved
    check (not is_application_cv or kind = 'saved');
  create index cvs_user_id_kind_idx on public.cvs (user_id, kind);

  alter table public.application_emails alter column application_id drop not null;
  alter table public.application_emails add column cv_id uuid;
  alter table public.application_emails add constraint application_emails_cv_fk
    foreign key (cv_id, user_id) references public.cvs (id, user_id) on delete set null (cv_id);
  alter table public.application_emails add column attachments jsonb not null default '[]'::jsonb
    check (jsonb_typeof(attachments) = 'array');
  create index application_emails_cv_id_user_id_idx on public.application_emails (cv_id, user_id);
  drop policy "Email : création par son propriétaire" on public.application_emails;
  create policy "Email : création par son propriétaire" on public.application_emails
    for insert to authenticated with check (
      user_id = (select public.requesting_user_id())
      and (application_id is null or exists (select 1 from public.applications a
           where a.id = application_id and a.user_id = (select public.requesting_user_id())))
    );
  ```
- **Vérification** : créer une branche Supabase (`create_branch`), y appliquer la migration (`apply_migration`), contrôler par SQL : insertion de 2 brouillons pour un même `user_id` refusée ; `is_application_cv = true` sur un `draft` refusé ; e-mail avec `application_id null` accepté. `get_advisors` sans nouvelle alerte. Puis appliquer au projet et supprimer la branche.
- **Dépendances** : aucune.

### Tâche 2 — Store : CV en cours, vidage du brouillon, CV des candidatures

- **Fichier** : `douzcv-react/src/models/cvStore.js`
- **But** : porter l'état « Mes CV » dans le store.
- **Détail** :
  - `defaultState` : ajouter `editingSavedCvId: null` (CV de Mes CV en cours de modification).
  - `applicationCv` devient `{ cvId, name, title, template, selectedAt } | null`.
  - Remplacer `selectApplicationCv()` par `setApplicationCv(cv)` (`cv` = résumé d'un CV enregistré) ; garder `clearApplicationCv()`.
  - Nouvelle action `clearDraftContent()` : remet `personalInfo`, `experiences`, `education`, `skills`, `languages`, `coverLetter` aux valeurs de `defaultState`, `editingSavedCvId: null` ; **conserve** `selectedTemplate`, `accentColor`, `fontFamily`, `spacing`, `applications`, `applicationCv`, `guestUser`.
  - Nouvelle action `loadIntoDraft({ content, design, coverLetter, savedCvId })` : remplace le contenu et le design du brouillon, `editingSavedCvId = savedCvId`.
- **Vérification** : `npm run build` ; contrôle manuel en tâche 8.
- **Dépendances** : aucune.

### Tâche 3 — Synchronisation : le brouillon seulement

- **Fichier** : `douzcv-react/src/controllers/cloudSyncController.js` (`SYNCED_KEYS`, `loadCloudData`, `saveCloudData`, `applicationToRow`)
- **But** : l'enregistrement automatique ne touche que le brouillon ; le CV des candidatures vient des CV enregistrés.
- **Détail** :
  - `SYNCED_KEYS` : retirer `applicationCv` (désormais écrit explicitement), ajouter `editingSavedCvId`.
  - `loadCloudData` : `from('cvs').select('*').eq('kind', 'draft').maybeSingle()` ; si aucun brouillon mais des CV enregistrés existent, renvoyer un état « brouillon vide » (ids neufs) plutôt que `null`, afin de ne pas réécrire l'identité ; lire en parallèle `from('cvs').select('id, title, template, content, application_cv_selected_at').eq('kind', 'saved').eq('is_application_cv', true).maybeSingle()` pour construire `applicationCv` (`cvId`, nom/poste tirés de `content.personalInfo`) ; lire `content.editingSavedCvId`.
  - `saveCloudData` : `upsert` du brouillon avec `kind: 'draft'`, `content.editingSavedCvId` ; **ne plus écrire** `is_application_cv` / `application_cv_selected_at`.
  - `applicationToRow(application, cvId)` : `cvId` = `state.applicationCv?.cvId ?? null` (et non plus l'id du brouillon).
- **Vérification** : `npm run build` ; navigateur connecté : rechargement → l'éditeur retrouve son contenu ; statut « Enregistré » après modification.
- **Dépendances** : 1, 2.

---

## Phase B — Mes CV

### Tâche 4 — Aperçu de CV alimenté par des données passées en propriété

- **Fichier** : `douzcv-react/src/views/components/CVPreview.jsx` (`CVPreview`)
- **But** : rendre un CV enregistré (miniatures de Mes CV, PDF joint) sans passer par le store.
- **Détail** : nouvelle prop facultative `cv = { personalInfo, experiences, education, skills, languages, selectedTemplate, accentColor, fontFamily, spacing }` ; si fournie, ces valeurs remplacent celles du store. Nouvelle prop `chrome = true` : `false` masque la barre de zoom flottante et les séparateurs de page (miniatures, rendu hors écran). Le moteur de pagination (`paginate`) reste actif.
- **Vérification** : l'éditeur et l'export s'affichent comme avant (aucune prop passée) ; `npm run build`.
- **Dépendances** : aucune.

### Tâche 5 — Copie d'images dans le Storage

- **Fichier** : `douzcv-react/src/controllers/imageStorageController.js`
- **But** : chaque CV enregistré a ses propres photo et signature.
- **Détail** : `export async function copyImage(supabase, bucket, fromPath, toPath)` (`storage.from(bucket).copy(fromPath, toPath)`, renvoie `toPath` ou `''` si `fromPath` vide) et `export async function removeImageIfAny(supabase, bucket, path)` (réutilise `removeImage`). Chemins à plat : `` `${userId}/cv-${cvId}-photo.jpg` ``, `` `${userId}/cv-${cvId}-signature.${ext}` `` (extension reprise de `fromPath`).
- **Vérification** : couverte par la tâche 6 (photo visible dans la miniature après vidage du brouillon).
- **Dépendances** : aucune.

### Tâche 6 — Contrôleur des CV enregistrés

- **Fichier** : `douzcv-react/src/controllers/savedCvController.js` (nouveau), client `getSupabase()`
- **But** : toutes les opérations de Mes CV.
- **Détail** :
  - `listSavedCvs()` → `cvs` `kind = 'saved'` triés par `updated_at desc` + lettre liée (`cover_letters` par `cv_id`) ; génère les URL signées des images.
  - `saveDraftAsCv({ state, userId, title })` : si `state.editingSavedCvId` → `update` de ce CV (contenu, design, titre inchangé) et de sa lettre ; sinon `insert` d'un CV `kind: 'saved'` + d'une lettre `cv_id` = nouveau CV. Copie des images (tâche 5) ; une photo remplacée supprime l'ancienne copie. Renvoie le CV enregistré.
  - `loadSavedCv(cvId)` → `{ content, design, coverLetter, savedCvId }` pour `loadIntoDraft`.
  - `duplicateSavedCv(cvId, userId)` → nouvelle ligne « {titre} (copie) » + lettre + copies d'images.
  - `renameSavedCv(cvId, title)` (titre 1–80 caractères).
  - `deleteSavedCv(cvId, userId)` → suppression de la lettre, du CV et de ses images.
  - `setApplicationCv(cvId)` → `update is_application_cv = false` sur les autres, puis `true` + `application_cv_selected_at = now()` sur celui-ci (l'index unique impose cet ordre).
  - Validation commune : prénom ou nom **et** poste non vides, sinon `Error('Ajoutez au moins votre nom et votre poste avant d’enregistrer.')`.
- **Vérification** : navigateur (tâche 8) ; erreurs Supabase remontées en message clair.
- **Dépendances** : 1, 2, 5.

### Tâche 7 — Bouton « Enregistrer dans Mes CV » dans l'éditeur

- **Fichiers** : `douzcv-react/src/views/pages/Editor.jsx` (barre `.editor-subheader-actions`), nouveau `douzcv-react/src/views/components/SaveCvDialog.jsx`, styles dans `douzcv-react/src/views/styles/mes-cv.css` (nouveau, importé par `App.jsx`)
- **But** : enregistrer le CV puis vider l'éditeur.
- **Détail** : bouton jaune « Enregistrer » (icône `Save`) avant « Exporter », visible sur mobile. Clic : `await flush()` ; si `editingSavedCvId` → enregistrement direct ; sinon `SaveCvDialog` (champ « Nom du CV » prérempli `CV – {poste}`, valider/annuler, Échap ferme, focus initial). Succès → bandeau `role="status"` « CV enregistré dans Mes CV » + lien, puis `clearDraftContent()` (vidage **après** la réponse du serveur). Échec → message d'erreur, rien n'est vidé. Bouton désactivé pendant l'envoi.
- **Vérification** : navigateur connecté : enregistrer → bandeau → éditeur vide (modèle conservé) → CV présent dans Mes CV ; erreur sans nom/poste ; mobile 390×844.
- **Dépendances** : 3, 6.

### Tâche 8 — Page Mes CV, route et navigation

- **Fichiers** : nouveau `douzcv-react/src/views/pages/MyCvs.jsx`, `douzcv-react/src/views/styles/mes-cv.css`, `douzcv-react/src/views/App.jsx` (`Navigation`, `MOBILE_TABS`, `AppContent` routes)
- **But** : la bibliothèque de CV.
- **Détail** : route protégée `/mes-cv` ; lien « Mes CV » dans `Navigation` et 5ᵉ onglet `MOBILE_TABS` (icône `Files`). Grille de cartes : miniature (`CVPreview` avec `cv` et `chrome={false}` dans un cadre `transform: scale(0.3)`), titre, poste, modèle, date relative, badge « CV des candidatures ». Actions : **Modifier** (si le brouillon contient des données et `editingSavedCvId` ≠ ce CV → fenêtre « Enregistrer d'abord / Remplacer / Annuler »), puis `loadIntoDraft` + `navigate('/editeur')` ; **Dupliquer** ; **Renommer** (champ en place) ; **Supprimer** (confirmation, mention des candidatures liées) ; **Utiliser pour mes candidatures**. États : chargement, erreur avec « Réessayer », vide (« Créer mon premier CV » → `/modeles`).
- **Vérification** : navigateur : chaque action, rechargement de page, 390×844 et 1440×900, navigation au clavier.
- **Dépendances** : 4, 6, 7.

### Tâche 9 — Candidatures branchées sur Mes CV

- **Fichiers** : `douzcv-react/src/views/pages/Applications.jsx`, `douzcv-react/src/views/components/CandidatureLock.jsx`, `douzcv-react/src/views/App.jsx` (`selectApplicationsLocked`)
- **But** : l'espace s'ouvre avec un CV choisi dans Mes CV.
- **Détail** : verrou = `!applicationCv`. `CandidatureLock` reçoit la liste des CV enregistrés (`listSavedCvs`) : sélection d'un CV complet (`getCvCompleteness(cv.content)`) → `setApplicationCv` (contrôleur + store) ; aucun CV → lien « Enregistrer un CV dans Mes CV ». « Changer de CV » → `clearApplicationCv` côté store **et** base. Cadenas de la navigation : ouvert si `applicationCv` existe.
- **Vérification** : navigateur : verrouillé sans CV choisi, déverrouillé après choix, persistant après rechargement ; suppression du CV choisi → reverrouillé.
- **Dépendances** : 3, 6, 8.

---

## Phase C — Paramètres

### Tâche 10 — Page Paramètres

- **Fichiers** : nouveau `douzcv-react/src/views/pages/Settings.jsx`, nouveau `douzcv-react/src/views/styles/settings.css`, `douzcv-react/src/views/App.jsx` (route `/parametres`, badge `.user-account-badge` → `/parametres`), `douzcv-react/src/views/pages/Login.jsx` (`SignedInPanel` remplacé par `<Navigate to="/modeles" />`)
- **But** : compte, mot de passe, déconnexion, effacement des données.
- **Détail** : sections **Mon compte** (photo, nom, e-mail Clerk) ; **Mot de passe** : si `user.passwordEnabled` → champs actuel / nouveau / confirmation → `user.updatePassword({ currentPassword, newPassword })` ; sinon « Définir un mot de passe » → `user.updatePassword({ newPassword })` ; règles affichées (8 caractères min.), erreurs Clerk traduites (`form_password_incorrect`, `form_password_pwned`, `form_password_length_too_short`) ; **Gmail** (emplacement réservé, rempli en tâche 15) ; **Se déconnecter** (`signOut({ redirectUrl: '/connexion' })`) ; **Zone sensible** : « Effacer toutes mes données » (logique actuelle de `SignedInPanel`, `deleteAllMyData`).
- **Vérification** : navigateur connecté : changement de mot de passe réel puis reconnexion ; mauvais mot de passe actuel → message ; déconnexion ; mobile.
- **Dépendances** : aucune (peut être faite en parallèle de la phase B).

---

## Phase D — Envoi d'e-mails

### Tâche 11 — Construction du message MIME (+ tests)

- **Fichiers** : nouveau `server/models/mimeMessage.model.js`, nouveau `server/models/mimeMessage.model.test.js`, `package.json` racine (script `"test:server": "node --test server/models/"`)
- **But** : produire un e-mail RFC 5322 valide, accents compris.
- **Détail** : `buildMimeMessage({ from, to, subject, text, attachments: [{ filename, contentType, base64 }] })` → chaîne CRLF ; objet en `=?UTF-8?B?…?=` ; corps `multipart/alternative` (texte + HTML échappé, sauts de ligne → `<br>`) dans un `multipart/mixed` ; pièces jointes en base64 coupées à 76 caractères ; noms de fichiers encodés (`filename*=UTF-8''…`). Validation : `to` (regex existante `EMAIL_RE`), objet ≤ 200 caractères, total base64 ≤ 4 000 000 caractères.
- **Tests** : objet accentué décodable ; présence et frontières des parties ; pièce jointe décodée identique à l'entrée ; refus d'un destinataire invalide ; refus au-delà de la limite.
- **Vérification** : `npm run test:server`.
- **Dépendances** : aucune.

### Tâche 12 — Route serveur `/api/mail/send`

- **Fichiers** : nouveau `server/models/gmail.model.js`, nouveau `server/controllers/mail.controller.js`, `server/routes/api.routes.js` (`router.post('/mail/send', mailController)`), nouveau `api/mail/send.js` (fonction Vercel, même délégation que `api/jobs.js`), `server/app.js` (`express.json({ limit: '4.5mb' })`), test `server/models/gmail.model.test.js`
- **But** : envoyer avec le Gmail de l'utilisateur connecté.
- **Détail** :
  - `getGoogleAccessToken(userId)` : `createClerkClient({ secretKey }).users.getUserOauthAccessToken(userId, 'google')` ; aucun jeton → erreur `GMAIL_NOT_CONNECTED` (409) ; `scopes` sans `GMAIL_SEND_SCOPE` → `GMAIL_SCOPE_MISSING` (409).
  - `sendGmail(accessToken, mime)` : `POST https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media`, `Content-Type: message/rfc822`, délai 20 s ; 401/403 → `GMAIL_SCOPE_MISSING` ; 429 ou `rateLimitExceeded`/`dailyLimitExceeded` → `GMAIL_QUOTA` (429) ; 400 → `INVALID_RECIPIENT` (400).
  - `mail.controller` : POST seulement ; `getClerkUserId` (401 sinon) ; corps `{ to, subject, text, attachments }` ; `from` = adresse du compte Google (champ `email` de l'external account, via `users.getUser`) ; réponse `{ id, threadId, from }` ou `{ error, code }`.
- **Tests** : `fetch` simulé (`globalThis.fetch` remplacé) : jeton absent → `GMAIL_NOT_CONNECTED` ; 403 Gmail → `GMAIL_SCOPE_MISSING` ; succès → `{ id }`.
- **Vérification** : `npm run test:server` ; `curl` sans jeton → 401.
- **Dépendances** : 11.

### Tâche 13 — Contrôleur Gmail côté navigateur

- **Fichiers** : nouveau `douzcv-react/src/controllers/gmailController.js`, `douzcv-react/src/controllers/applicationEmailController.js` (`recordApplicationEmail`)
- **But** : état de connexion, connexion, envoi et historique.
- **Détail** :
  - `getGmailStatus(user)` → `{ connected, email }` : external account `provider === 'google'` et `approvedScopes` contient `GMAIL_SEND_SCOPE`.
  - `connectGmail(user, returnTo)` : compte Google existant → `externalAccount.reauthorize({ additionalScopes: [GMAIL_SEND_SCOPE], redirectUrl })` ; sinon `user.createExternalAccount({ strategy: 'oauth_google', additionalScopes: [GMAIL_SEND_SCOPE], redirectUrl })` ; redirection vers `verification.externalVerificationRedirectURL`.
  - `sendEmail({ to, subject, text, attachments, applicationId, cvId })` → `POST /api/mail/send` (jeton Clerk, comme `geminiController`) ; succès → `recordApplicationEmail({ …, channel: 'gmail_api', status: 'sent', gmailMessageId, cvId, attachments: [{ name, size }] })` ; codes d'erreur traduits en français.
  - `recordApplicationEmail` : accepte `applicationId` nul, `status`, `gmailMessageId`, `cvId`, `attachments`, `sentAt`.
- **Vérification** : après tâche 16 : bouton « Connecter Gmail » → consentement Google → retour avec statut connecté.
- **Dépendances** : 1, 12.

### Tâche 14 — PDF d'un CV enregistré et de sa lettre

- **Fichier** : nouveau `douzcv-react/src/controllers/savedCvPdfController.js` ; réutilise `renderPreviewToPdfBlob` (`pdfExportController.js`)
- **But** : produire les pièces jointes sans afficher le CV.
- **Détail** : `renderSavedCvPdfs(savedCv, { includeLetter })` : monte hors écran (`createRoot` dans un conteneur `position: fixed; left: -10000px`) `CVPreview` (`cv`, `chrome={false}`, `showPlaceholders={false}`) puis `CoverLetterPreview` (`letter`, `personalInfo`, `letterTemplateId`) ; attend `document.fonts.ready` + 2 images ; `renderPreviewToPdfBlob(el, { scale: 1.5, quality: 0.85 })` ; démonte ; renvoie `[{ filename: 'CV_Prenom_Nom.pdf', blob }, …]` (noms via `documentName`).
- **Vérification** : navigateur : 2 PDF produits, chacun < 1 Mo, pages identiques à l'export classique.
- **Dépendances** : 4, 6.

### Tâche 15 — Fenêtre d'envoi, onglet E-mails et section Gmail des Paramètres

- **Fichiers** : nouveau `douzcv-react/src/views/components/EmailComposer.jsx`, nouveau `douzcv-react/src/views/components/EmailHistory.jsx`, `douzcv-react/src/views/pages/Applications.jsx` (3ᵉ onglet), `douzcv-react/src/views/components/JobOffersBoard.jsx` et `ApplicationsTracker.jsx` (le ✉ ouvre la fenêtre), `douzcv-react/src/views/pages/Settings.jsx` (section Gmail), `douzcv-react/src/views/styles/applications-space.css`
- **But** : écrire et envoyer sans quitter douzCv.
- **Détail** : `EmailComposer` (fenêtre modale accessible : `role="dialog"`, focus piégé, Échap) : De (statut Gmail ou bouton « Connecter Gmail »), À, Objet, Message (préremplis par `buildDefaultEmail`), pièces jointes (CV + lettre du CV des candidatures, cases à cocher, poids affiché, alerte > 3 Mo), Envoyer (désactivé pendant l'envoi). Succès → fermeture, bandeau « E-mail envoyé à … », candidature liée passée à `applied` (`updateApplication`). `EmailHistory` : liste `application_emails` (date, destinataire, objet, CV, statut), bouton « Nouvel e-mail ». Section Gmail des Paramètres : adresse connectée / Connecter / Déconnecter (`externalAccount.destroy()` après confirmation).
- **Vérification** : navigateur : préremplissage depuis une offre, erreurs (destinataire invalide, > 3 Mo, Gmail non connecté), mobile 390×844.
- **Dépendances** : 9, 13, 14.

---

## Phase E — Mise en route et vérification

### Tâche 16 — Guide de configuration Gmail

- **Fichier** : nouveau `docs/gmail-mise-en-route.md`
- **But** : permettre au propriétaire de configurer Google Cloud et Clerk.
- **Détail** : étapes illustrées : projet Google Cloud ; activer « Gmail API » ; écran de consentement (Externe, nom douzCv, e-mail d'assistance, domaine autorisé, autorisation `gmail.send`, utilisateurs de test) ; identifiants OAuth « Application Web » avec l'URI de redirection copiée depuis Clerk ; Clerk → SSO connections → Google → « Use custom credentials » + Client ID/Secret + « Scopes » `gmail.send` ; test. Limites : 100 utilisateurs de test et écran « application non validée » tant que Google n'a pas vérifié l'application.
- **Vérification** : relecture ; exécution par le propriétaire.
- **Dépendances** : aucune.

### Tâche 17 — Vérification complète et livraison

- **But** : prouver le fonctionnement de bout en bout.
- **Détail** : `npm run test:server` ; `npm run build` ; navigateur connecté (390×844 et 1440×900) : enregistrer → vider → Mes CV → modifier → mettre à jour → dupliquer → renommer → supprimer ; choisir le CV des candidatures ; Paramètres (mot de passe, déconnexion) ; **envoi réel** d'un e-mail de test vers l'adresse du propriétaire avec CV et lettre joints (réception vérifiée, présence dans « Envoyés » Gmail et dans l'onglet E-mails) ; régressions : export PDF, lettre de motivation, assistant IA, offres. `get_advisors` Supabase. Fusion de `feat/mes-cv-parametres-emails` dans `main` et poussée.
- **Dépendances** : 1 à 16.

---

## Correspondance conception → tâches

| Exigence (conception) | Tâches |
|---|---|
| § 3.1 base de données | 1 |
| § 3.2 copies d'images | 5, 6 |
| § 3.3 store / synchro / contrôleurs | 2, 3, 6, 13, 14 |
| § 3.4 serveur Gmail | 11, 12 |
| § 3.5 Paramètres | 10, 15 |
| § 4 parcours éditeur / Mes CV / candidatures / fenêtre d'envoi | 7, 8, 9, 15 |
| § 5 erreurs | 6, 7, 11, 12, 13, 15 |
| § 6 tests | 1, 11, 12, 17 |
| § 8 prérequis | 16 |
