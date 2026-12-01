# Envoi d'e-mails depuis douzCv — mise en route Gmail

douzCv envoie les candidatures **depuis le Gmail de chaque utilisateur**. Il faut pour cela une seule configuration, faite une fois par le propriétaire du projet : un projet Google Cloud (qui autorise l'envoi) relié à Clerk (qui gère la connexion Google).

Durée : environ 20 minutes. Aucun code à modifier, aucune variable d'environnement à ajouter.

---

## Étape 1 — Créer le projet Google Cloud

1. Ouvrez <https://console.cloud.google.com/> avec votre compte Google.
2. En haut, cliquez sur le sélecteur de projet → **Nouveau projet** → nom : `douzCv` → **Créer**.
3. Vérifiez que le projet `douzCv` est bien sélectionné en haut de la page.

## Étape 2 — Activer l'API Gmail

1. Menu ☰ → **API et services** → **Bibliothèque**.
2. Cherchez **Gmail API** → ouvrez-la → **Activer**.

## Étape 3 — Configurer l'écran de consentement

1. Menu ☰ → **API et services** → **Écran de consentement OAuth** (ou **Google Auth Platform** → **Branding**).
2. Type d'utilisateurs : **Externe** → **Créer**.
3. Renseignez :
   - **Nom de l'application** : `douzCv`
   - **Adresse e-mail d'assistance** : votre adresse
   - **Domaines autorisés** : `vercel.app` (et votre propre domaine si vous en avez un)
   - **Coordonnées du développeur** : votre adresse
4. **Accès aux données / Champs d'application** → **Ajouter ou supprimer des champs d'application** → cochez (ou collez dans « Ajouter manuellement ») :
   - `https://www.googleapis.com/auth/gmail.send`
   - (déjà présents normalement : `openid`, `email`, `profile`)
5. **Audience / Utilisateurs de test** → ajoutez votre adresse Gmail et celles des personnes qui testeront.
   > Tant que l'application n'est pas « validée » par Google, **100 utilisateurs de test maximum**, et Google affiche un écran « Cette application n'a pas été validée » (cliquer sur « Continuer »).

## Étape 4 — Créer les identifiants OAuth

1. Ouvrez Clerk (<https://dashboard.clerk.com>) → votre application → **Configure** → **SSO connections** → **Google** → activez **Use custom credentials**.
   Clerk affiche une **Authorized Redirect URI** : copiez-la.
2. Retour dans Google Cloud : ☰ → **API et services** → **Identifiants** → **Créer des identifiants** → **ID client OAuth**.
   - Type : **Application Web**
   - Nom : `douzCv Clerk`
   - **URI de redirection autorisés** : collez l'URI copiée depuis Clerk
   - **Créer** → copiez le **Client ID** et le **Client Secret**.

## Étape 5 — Relier Google à Clerk

Dans Clerk, page **Google** (étape 4.1) :

1. Collez le **Client ID** et le **Client Secret**.
2. **Scopes** : ajoutez `https://www.googleapis.com/auth/gmail.send`.
3. Gardez **Enable for sign-up and sign-in** activé → **Save**.

> En mode développement Clerk (clé `pk_test…`), ces réglages se font dans l'instance **Development** ; refaites-les dans l'instance **Production** le jour de la mise en production.

## Étape 6 — Tester

1. Ouvrez douzCv → **Paramètres** → **Connecter Gmail** → choisissez votre compte → acceptez l'autorisation d'envoi.
2. **Mes candidatures** → onglet **E-mails** → **Nouvel e-mail** → mettez **votre propre adresse** comme destinataire → **Envoyer**.
3. Vérifiez : l'e-mail est reçu avec le CV (et la lettre) en PDF, et il apparaît dans vos « Envoyés » Gmail et dans l'onglet E-mails.

## En cas de problème

| Message dans douzCv | Cause probable | Solution |
|---|---|---|
| « Connectez d'abord votre compte Gmail » | Pas de compte Google lié | Paramètres → Connecter Gmail |
| « douzCv n'a pas (ou plus) l'autorisation… » | Autorisation `gmail.send` absente ou retirée | Vérifier l'étape 5 (Scopes), puis Connecter Gmail à nouveau |
| Google : « accès bloqué » / « erreur 403 access_denied » | Votre adresse n'est pas dans les utilisateurs de test | Étape 3.5 |
| Google : « redirect_uri_mismatch » | URI de redirection différente de celle de Clerk | Étape 4.2 : recopier exactement l'URI de Clerk |
| « Quota d'envoi Gmail atteint » | ≈ 500 envois par jour (compte gratuit) | Réessayer le lendemain |

## Pour aller plus loin (au-delà de 100 utilisateurs)

Demandez la **validation de l'application** dans Google Cloud (écran de consentement → **Publier l'application** → **Préparer la validation**) : page de confidentialité, vidéo de démonstration de l'usage de `gmail.send`, et vérification du domaine. Comptez quelques jours à quelques semaines.
