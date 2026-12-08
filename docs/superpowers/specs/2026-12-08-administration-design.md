# Page Administration — conception

## Intention
Le compte de l'équipe douzCv (olivieratangana3@gmail.com) administre la plateforme : il voit combien de personnes sont inscrites, qui s'est connecté et quand, et peut bloquer ou supprimer un compte.

## Objectifs
- Nombre total d'inscrits.
- Liste des utilisateurs : photo, nom, e-mail, date d'inscription, dernière connexion, dernière activité, statut (actif, bloqué, admin). Triée par activité la plus récente. Recherche par nom ou e-mail.
- Bloquer / débloquer un compte (blocage Clerk : connexion impossible, sessions coupées, données gardées).
- Supprimer un compte : toutes ses données Supabase (profil → CV, lettres, candidatures, e-mails en cascade ; images des dossiers `avatars` et `signatures`), puis le compte Clerk. Irréversible, confirmation obligatoire.

## Non-objectifs
Rôles multiples, statistiques avancées, journal d'audit consultable, modification des données d'un utilisateur, envoi de messages.

## Anti-objectifs
- Un non-administrateur ne doit jamais pouvoir lister ni agir, même en appelant l'API à la main.
- La clé secrète Supabase ne doit jamais atteindre le navigateur ni le dépôt.
- Un administrateur ne peut ni se bloquer ni se supprimer lui-même, ni agir sur un autre administrateur.

## Approches
- **A. Clé serveur Supabase (`SUPABASE_SECRET_KEY`) — retenue par l'utilisateur.** Le serveur efface les données par l'API REST de Supabase (sans nouvelle dépendance, via `fetch`).
- B. Fonction SQL réservée à l'admin : pas de nouveau secret, mais changement de schéma.
- C. Supprimer seulement le compte Clerk : écartée (données orphelines, contraire à la page Confidentialité).

## Conception
- **Qui est admin :** variable serveur `ADMIN_USER_IDS` (identifiants Clerk séparés par des virgules), dans `.env` et Vercel. Vérifiée à chaque appel à partir du jeton Clerk (`getClerkUserId`).
- **API :** une fonction `api/admin/users.js` (Express : `/api/admin/users`), contrôleur `server/controllers/admin.controller.js`, logique dans `server/models/admin.model.js`.
  - `GET ?offset=&query=` → `{ total, users: [...] }` (Clerk `getUserList`, 100 par page, ordre `-last_active_at`). 403 si pas admin.
  - `POST { action: 'ban' | 'unban' | 'delete', userId }`. Ordre de la suppression : données Supabase d'abord, puis Clerk ; si les données échouent, le compte Clerk reste (nouvel essai possible).
  - Limite de débit, en-têtes de sécurité, trace `admin_action` (admin, action, cible) sans donnée personnelle.
- **Interface :** page `/admin` (connexion requise). Dans Paramètres, une carte « Administration » n'apparaît que si l'API répond pour ce compte (elle affiche le nombre d'inscrits et ouvre la page). Liste en tableau sur ordinateur, en cartes sur mobile ; dates relatives (« il y a 2 h »). Bloquer : action directe, réversible. Supprimer : fenêtre de confirmation qui nomme le compte et dit que c'est définitif.

## Laissé au constructeur
Mise en forme exacte dans le thème « mission » existant ; libellés courts.

## Prérequis côté utilisateur
Ajouter `SUPABASE_SECRET_KEY` et `ADMIN_USER_IDS` dans `.env` (local) et dans les variables d'environnement Vercel.
