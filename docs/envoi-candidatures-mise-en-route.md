# Suivi de mes candidatures et envoi par e-mail — mise en route

## Ce que fait la page « Suivi » (`/suivi`)

- Dans le tableau des offres (« Mes candidatures »), **Suivre** ajoute l'offre au suivi avec ses contacts : e-mail du recruteur, mobile / WhatsApp, lien de candidature et date limite.
- Le suivi range les candidatures par étape : **À envoyer → Envoyée → Entretien → Offre reçue → Sans suite**. L'ancien tableau Kanban est supprimé.
- **Envoyer par e-mail** (uniquement quand l'offre donne un e-mail) ouvre une fenêtre d'envoi qui contient :
  - le destinataire, l'objet et un message déjà rempli ;
  - le bouton **Rédiger avec l'IA** (Gemini) : l'utilisateur relit et corrige le message avant l'envoi ;
  - le **CV en PDF**, généré automatiquement depuis le modèle choisi ;
  - une lettre de motivation facultative : celle rédigée dans douzCv ou un fichier PDF ;
  - une option pour recevoir une copie.
- Après l'envoi, la candidature passe en « Envoyée » et garde l'historique des envois.
- Si l'offre ne donne qu'un numéro WhatsApp, le bouton **WhatsApp** ouvre la conversation avec un message prérempli.
- Si l'offre n'a pas d'e-mail, l'utilisateur peut en ajouter un sur la fiche.

## Technologies

| Rôle | Outil |
|---|---|
| Envoi des e-mails | [Nodemailer](https://nodemailer.com) (SMTP), route `POST /api/mail` (Express en local, fonction Vercel `api/mail.js`) |
| PDF du CV et de la lettre | html2pdf.js (déjà utilisé pour l'export), rendu dans le navigateur |
| Rédaction IA | Gemini via `POST /api/gemini` (réponse JSON) |
| Tests | `node --test` avec un faux serveur SMTP (`smtp-server`, `mailparser`) |

Protections côté serveur :
- adresses vérifiées ;
- uniquement des PDF (signature `%PDF` contrôlée), 3 pièces jointes et 3,5 Mo maximum ;
- objet protégé contre l'injection d'en-têtes ;
- 15 envois par heure et par adresse IP.

Le recruteur voit l'expéditeur « Prénom Nom via douzCv ». Quand il clique sur **Répondre**, sa réponse va directement au candidat (`Reply-To`).

## Activer l'envoi (une fois)

### Option A — Gmail (le plus simple pour commencer)

1. Sur le compte Google qui enverra les e-mails, activer la **validation en 2 étapes**.
2. Ouvrir **Compte Google → Sécurité → Mots de passe des applications**, puis créer un mot de passe « douzCv » (16 caractères).
3. Dans `.env` à la racine (en local) et dans les variables Vercel :

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=votre.adresse@gmail.com
SMTP_PASS=le mot de passe d'application
MAIL_FROM_NAME=douzCv
```

Limite de Gmail : environ 500 e-mails par jour.

### Option B — Brevo (pour la production)

1. Créer un compte sur [brevo.com](https://www.brevo.com) (300 e-mails par jour gratuits), puis valider l'adresse ou le domaine expéditeur.
2. Ouvrir **SMTP & API → SMTP** et récupérer l'identifiant et la clé SMTP.

```
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=identifiant SMTP Brevo
SMTP_PASS=clé SMTP Brevo
MAIL_FROM_ADDRESS=candidatures@votre-domaine.cm
MAIL_FROM_NAME=douzCv
```

Sans ces variables, la fenêtre d'envoi s'affiche quand même. Le bouton d'envoi est alors désactivé, et l'utilisateur peut ouvrir le message dans sa propre messagerie, sans pièce jointe.

## Réparer l'IA Gemini

La clé actuelle (`VITE_GEMINI_API_KEY` dans `douzcv-react/.env`, qui commence par `AQ.`) est refusée par Google : « API key not valid ». C'est pour cela que l'évaluation IA et la rédaction ne marchaient pas.

1. Créer une clé sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey) : elle commence par `AIza`.
2. La placer dans `GEMINI_API_KEY`, dans le `.env` à la racine (local) et dans les variables d'environnement Vercel, puis redéployer.

Corrections du code dans cette version :
- La limite de réponse était de 800 jetons. Les modèles Gemini 2.5 « réfléchissent » avant de répondre et ces jetons comptent dans la limite : la réponse JSON de l'évaluation était coupée et l'analyse échouait. La limite passe à 4096 jetons pour l'évaluation, avec la réflexion désactivée et une réponse JSON stricte.
- La clé passe dans l'en-tête `x-goog-api-key`, et non plus dans l'URL.
- Une clé refusée donne maintenant un message clair, et les erreurs d'évaluation s'affichent en haut de la page (avant, elles étaient invisibles en dehors du formulaire d'ajout).

## Commandes

```bash
npm run test:server   # extraction des offres + envoi d'e-mails (faux serveur SMTP)
```
