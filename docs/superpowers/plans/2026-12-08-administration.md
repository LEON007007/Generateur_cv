# Page Administration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une page `/admin`, réservée aux comptes listés dans `ADMIN_USER_IDS`, qui liste les inscrits et permet de bloquer, débloquer ou supprimer un compte (données Supabase comprises).

**Architecture:** Fonction serveur unique `/api/admin/users` (Express + Vercel) : contrôleur `server/controllers/admin.controller.js`, logique dans `server/models/admin.model.js` (Clerk via `@clerk/backend`, Supabase via REST + clé `service_role`, sans nouvelle dépendance). Client : `douzcv-react/src/controllers/adminController.js`, page `views/pages/Admin.jsx`, carte dans `Settings.jsx`.

**Tech Stack:** Node `node:test`, `@clerk/backend` 3.34 (`createClerkClient`, `users.getUserList/banUser/unbanUser/deleteUser`), React 19, react-router.

**Spec:** `docs/superpowers/specs/2026-12-08-administration-design.md`

## Global Constraints
- Admin = identifiant Clerk présent dans `ADMIN_USER_IDS` (virgules), vérifié côté serveur à chaque appel ; sinon 403 `FORBIDDEN`.
- `SUPABASE_SECRET_KEY` lue uniquement côté serveur ; jamais renvoyée, jamais journalisée.
- Interdit : agir sur soi-même ou sur un autre admin (400 `FORBIDDEN_TARGET`).
- Suppression : données Supabase d'abord, puis Clerk. Textes en français.
- Aucune clé dans le dépôt ; `.env.example` reçoit les noms vides.

## Review Focus
- `ADMIN_USER_IDS` vide ou absent → personne n'est admin (jamais « tout le monde »).
- `userId` cible mal formé (pas `user_…`) → 400, aucun appel Clerk/Supabase.
- Échec de l'effacement Supabase → le compte Clerk n'est pas supprimé.
- Clé `service_role` absente → la suppression répond 503 clair, le blocage reste possible.
- Dossier d'images vide → la suppression réussit quand même.

---

### Task 1: Modèle serveur `admin.model.js`

**Files:** Create `server/models/admin.model.js`, Test `server/models/admin.model.test.js`

**Interfaces — Produces:**
- `isAdmin(userId: string, env = process.env): boolean`
- `toAdminUser(clerkUser, adminIds: Set<string>) -> { id, name, email, imageUrl, createdAt, lastSignInAt, lastActiveAt, banned, isAdmin }`
- `deleteUserData(userId, { url, serviceKey, fetchImpl = fetch }): Promise<void>` — liste puis supprime `avatars/<id>/*` et `signatures/<id>/*` (Storage REST), puis `DELETE /rest/v1/profiles?id=eq.<id>` ; lève une erreur au premier échec.

- [ ] Tests : `isAdmin` (liste avec espaces, absent → false pour tous) ; `toAdminUser` (e-mail principal choisi, admin marqué) ; `deleteUserData` (ordre des appels, en-têtes `apikey`/`Authorization`, dossier vide OK, échec profil → rejet).
- [ ] RED, implémenter, GREEN : `npm run test:server`.

### Task 2: Contrôleur + routes

**Files:** Create `server/controllers/admin.controller.js`, `api/admin/users.js` ; Modify `server/routes/api.routes.js` ; Test `server/controllers/admin.controller.test.js`.

**Interfaces — Consumes:** Task 1. **Produces:** `GET /api/admin/users?offset&query` → `{ total, users }` ; `POST { action, userId }` → `{ ok: true, user? }`.

- [ ] Tests (Clerk et modèle simulés par injection `createAdminController({ getUserId, clerk, env, deleteData })`) : 401 sans jeton, 403 non-admin, liste OK, 400 cible = soi / admin / id invalide, `delete` appelle `deleteData` avant `clerk.users.deleteUser`, échec données → pas de `deleteUser`, 503 sans clé service.
- [ ] RED, implémenter (CORS/sécurité/limite de débit comme `mail.controller.js`, trace `admin_action`), GREEN.

### Task 3: Interface

**Files:** Create `douzcv-react/src/controllers/adminController.js`, `douzcv-react/src/views/pages/Admin.jsx`, styles dans `douzcv-react/src/views/styles/mes-cv.css` ; Modify `App.jsx` (route `/admin` protégée), `Settings.jsx` (carte visible si `listUsers` répond).

- [ ] `listAdminUsers({ offset, query })`, `adminAction(action, userId)` avec `getSessionToken`.
- [ ] Page : total, recherche, tableau (cartes sur mobile), Bloquer/Débloquer, Supprimer avec `AppDialog` de confirmation ; 403 → message « Page réservée à l'administration ».
- [ ] `.env.example` : `SUPABASE_SECRET_KEY=`, `ADMIN_USER_IDS=`.
- [ ] Vérifier avec Playwright (liste, recherche ; blocage testé seulement sur accord de l'utilisateur).
