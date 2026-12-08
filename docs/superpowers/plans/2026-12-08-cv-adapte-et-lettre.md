# CV adapté ouvert directement + lettre depuis l'offre — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** depuis « Détails de l'offre », le CV adapté s'ouvre toujours dans l'éditeur et un bouton crée la lettre de
motivation remplie et rédigée à partir de l'offre.

**Architecture :** la partie pure de la lettre (consigne, lecture du JSON, champs à fusionner) va dans
`coverLetterController.js`, testée avec `node --test`. Le remplacement du contenu de l'éditeur, aujourd'hui dans
`MyCvs.jsx`, passe dans `savedCvController.js` pour être partagé. `JobDetailsDialog.jsx` orchestre.

**Tech Stack :** React 19, Zustand (`useCVStore`), Supabase, `node --test` (script `npm test` de `douzcv-react`).

**Spec :** `docs/superpowers/specs/2026-12-08-cv-adapte-et-lettre-design.md`

## Global Constraints

- Aucun destinataire, adresse ou référence inventé : chaîne vide si l'annonce n'en donne pas.
- Un seul appel d'IA par lettre : `generateWithGemini({ prompt, systemInstruction, maxOutputTokens: 2048, json: true })`.
- Extrait de l'offre : 4 000 caractères au plus (dans la consigne et dans `jobDescription`).
- Objet : `Candidature au poste de ${offer.title}`.
- Signature, lieu, date et modèle de lettre jamais modifiés par ce flux.
- Rien n'est remplacé dans l'éditeur sans enregistrement préalable réussi ou choix explicite « Remplacer quand même ».
- La lettre est générée AVANT de toucher à l'éditeur : une erreur d'IA ne modifie rien.

## Review Focus

1. L'éditeur contient déjà le CV visé (`editingSavedCvId === cible.id`), avec des modifications non enregistrées → on le
   garde, aucune sauvegarde ni rechargement ; la lettre s'y fusionne.
2. L'enregistrement automatique échoue (nom manquant) → fenêtre « Remplacer quand même » / « Annuler » ; « Annuler »
   ne change rien.
3. Réponse d'IA sans destinataire → champs vides, pas de nom inventé (test tâche 1).
4. Erreur d'IA (quota, JSON illisible) → message dans la fenêtre ; éditeur et lettre intacts.
5. Description d'offre très longue → tronquée à 4 000 caractères (test tâche 1).

---

### Task 1 : lettre depuis une offre (partie pure + appel)

**Files :**
- Modify : `douzcv-react/src/controllers/coverLetterController.js` (import `./geminiController.js` avec l'extension,
  pour Node)
- Modify : `douzcv-react/src/controllers/applicationController.js` (même correction d'import)
- Test : `douzcv-react/src/controllers/coverLetterController.test.js` (nouveau)

**Interfaces :**
- Produces :
  - `buildOfferLetterPrompt(cvState, offer) → string` — `cvState` a la forme du store ou de `savedCv.cv` (+ `coverLetter`
    facultatif) ; `offer = { title, company, city, description }`. Réutilise `buildCoverLetterUserPrompt` avec
    `jobTitle/companyName/jobDescription` tirés de l'offre, puis ajoute les consignes d'extraction et le format JSON
    `{"recipientName": "", "recipientAddress": "", "jobReference": "", "body": ""}`.
  - `parseOfferLetter(text) → { recipientName, recipientAddress, jobReference, body }` — via `parseJsonObject`
    (`applicationController.js`) ; chaînes coupées de leurs espaces ; `body` vide → `Error('L’IA n’a pas rédigé la lettre. Réessayez.')`.
  - `offerToLetterFields(offer, parsed) → { jobTitle, companyName, jobDescription, jobReference, recipientName, recipientAddress, subject, body }`.
  - `generateLetterForOffer(cvState, offer) → Promise<champs ci-dessus>` (un appel, voir Global Constraints).

- [ ] **Step 1 : tests qui échouent**
  - `buildOfferLetterPrompt contient l'offre et interdit d'inventer le destinataire` : la consigne contient le titre,
    l'entreprise, « N'invente aucun destinataire », et la description tronquée (description de 5 000 « a » → au plus
    4 000 « a » consécutifs).
  - `parseOfferLetter lit un bloc JSON` : entrée `'```json\n{"recipientName":" M. Paul Ndi, Directeur Général ","body":" Texte "}\n```'`
    → `{ recipientName: 'M. Paul Ndi, Directeur Général', recipientAddress: '', jobReference: '', body: 'Texte' }`.
  - `parseOfferLetter refuse un corps vide` : `'{"body":""}'` → rejet avec le message ci-dessus.
  - `offerToLetterFields remplit l'objet et l'extrait` : `subject === 'Candidature au poste de Comptable'`,
    `jobDescription.length <= 4000`, `companyName === offer.company`.
- [ ] **Step 2 :** `cd douzcv-react && npm test` → FAIL (fonctions absentes).
- [ ] **Step 3 :** implémenter ; consigne système dédiée `OFFER_LETTER_SYSTEM_INSTRUCTION` = règles de
  `COVER_LETTER_SYSTEM_INSTRUCTION` pour `body` + « Réponds seulement avec un objet JSON valide ».
- [ ] **Step 4 :** `npm test` → PASS (cloudSync compris).

### Task 2 : remplacement partagé du contenu de l'éditeur

**Files :**
- Modify : `douzcv-react/src/controllers/savedCvController.js`
- Modify : `douzcv-react/src/views/pages/MyCvs.jsx`

**Interfaces :**
- Produces :
  - `draftHasContent(state) → boolean` (déplacée depuis `MyCvs.jsx`, version la plus complète ; la copie de
    `JobDetailsDialog.jsx` est supprimée à la tâche 3).
  - `openSavedCvInDraft(savedCv, { userId, saveDraftFirst = false }) → Promise<void>` : corps actuel de
    `openInEditor` de `MyCvs.jsx` sans `flush` ni `navigate` (validation + `saveDraftAsCv` si `saveDraftFirst`,
    puis `prepareSavedCvForEditing` + `useCVStore.getState().loadIntoDraft`).
- [ ] **Step 1 :** déplacer ; `MyCvs.jsx` appelle `openSavedCvInDraft` entre ses `flush()` et garde son `navigate`.
- [ ] **Step 2 :** `npm test` → PASS ; `npm run build` → `built in`. (Pas de test unitaire : tout passe par Supabase ;
  vérifié à la tâche 4.)

### Task 3 : boutons dans `JobDetailsDialog.jsx`

**Files :**
- Modify : `douzcv-react/src/views/components/JobDetailsDialog.jsx` (+ styles existants `job-compat-*` si un bouton
  en a besoin)

**Interfaces :**
- Consumes : `openSavedCvInDraft`, `draftHasContent` (tâche 2) ; `generateLetterForOffer` (tâche 1) ;
  `useCVStore.getState().mergeCoverLetter`.

- [ ] **Step 1 :** `putInEditor(target, then)` dans `CompatibilityPanel` :
  `editingSavedCvId === target.id` → `then()` ; éditeur vide → `openSavedCvInDraft(target)` puis `then()` ; sinon
  `openSavedCvInDraft(target, { saveDraftFirst: true })` puis `then()` ; si cet enregistrement lève une erreur →
  fenêtre `AppDialog` « Le CV en cours n’a pas pu être enregistré » avec le message, boutons « Annuler » et
  « Remplacer quand même » (→ `openSavedCvInDraft(target)` puis `then()`). `flush()` avant et après.
- [ ] **Step 2 :** « Adapter » : après `duplicateSavedCv`, `adapted = await getSavedCv(newId)` ; `putInEditor(adapted, …)` ;
  état « fait » = « « {titre} » est ouvert dans l’éditeur » + bouton « Voir mon CV adapté » (→ `/editeur`) ; la copie
  est gardée pour la lettre.
- [ ] **Step 3 :** bouton « Créer la lettre de motivation » (icône `FileSignature`), visible dès que `analysis` existe :
  cible = copie adaptée si créée, sinon `savedCv` ; `fields = await generateLetterForOffer({ ...cible.cv, coverLetter: cible.coverLetter }, job)` ;
  puis `putInEditor(cible, () => { mergeCoverLetter(fields); navigate('/lettre-motivation') })`. Chargement
  « Rédaction de la lettre… », erreur affichée sous le bouton.
- [ ] **Step 4 :** `npm test` → PASS ; `npm run build` → `built in`.

### Task 4 : vérification dans l'app (Playwright)

- [ ] **Step 1 :** l'utilisateur se connecte dans la fenêtre Playwright. Candidatures → une offre → « Tester ma
  compatibilité » → « Créer la lettre de motivation » : la page Lettre s'ouvre avec poste, entreprise, objet et corps.
- [ ] **Step 2 :** score ≥ 50 : « Adapter mon CV » avec un autre CV dans l'éditeur → l'ancien apparaît dans Mes CV,
  la copie adaptée est dans l'éditeur ; puis « Créer la lettre » utilise la copie adaptée.
