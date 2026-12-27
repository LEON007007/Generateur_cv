# « Chaque matin », étape 1 (rapport de 7 h) — plan de construction

**But :** envoyer chaque matin à la personne un rapport des offres récentes qui correspondent à son CV et à sa ville.
Aucune candidature ne part à cette étape.

**Conception :** `docs/superpowers/specs/2026-12-27-chaque-matin-design.md` (validée le 2026-12-27).

**Méthode :** le minuteur Supabase appelle `/api/matin` sur Vercel toutes les 5 minutes de 7 h 00 à 7 h 55 (6 h UTC), seulement s'il reste
des personnes à servir. Construction directe dans cette session, tests d'abord pour les règles.

**Écart avec la conception :** pas de lecture séparée à 6 h 30. Chaque passage lit les sites une fois, puis sert tout le monde.

## Règles valables partout

- Aucun e-mail vers une autre adresse que celle de la personne.
- Offre retenue : publiée hier ou aujourd'hui, non expirée, jamais déjà signalée, bon pays, ville choisie (ou ville non précisée), ou télétravail si coché.
- Note minimale : 50 avec l'IA ; sans IA, 30 au calcul par mots-clés, et le rapport le dit. Dix offres au plus.
- Un rapport par personne et par jour ; l'e-mail n'est jamais envoyé deux fois.
- Pendant l'essai, seul un compte qui a déjà une ligne `auto_settings` voit l'onglet.

## Tâches

- [x] **1. Base.** `supabase/migrations/20261227200000_chaque_matin.sql` : `auto_settings`, `auto_reports`, `auto_runs`, fonctions
  `matin_claim(p_day date, p_limit int)` et `matin_tick()`.
- [x] **2. Classement partagé.** `douzcv-react/src/controllers/offerRanking.js` : `rankOffers({ cv, offers, generate })` → `Map(id → { score, reason })`,
  utilisé par le navigateur et par le serveur.
- [x] **3. Collecte.** `collectOffers(keyword)` → `{ jobs, failed, sites }` dans `jobOffer.model.js` ; `searchJobOffers` s'en sert.
- [x] **4. Règles et rapport.** `server/models/matin.model.js` : `selectOffers`, `rankForReport`, `buildReport`. Tests : dates, ville, télétravail,
  déjà signalée, jour vide, IA absente, sites en panne.
- [x] **5. Passage de 7 h.** `server/controllers/matin.controller.js`, `api/matin.js` (300 s). Jeton à usage unique, ou personne connectée
  pour un exemple à l'écran. Tests : jeton refusé, Gmail déconnecté, reprise sans second e-mail.
- [x] **6. Onglet « Chaque matin »**, rapports dans la cloche, effacement des données.
- [x] **7. Contrôles, mise en ligne, minuteur, ouverture au compte du propriétaire.**

## Points de vigilance

- CV supprimé après l'activation : le rapport demande d'en choisir un autre.
- Tous les sites en panne : le rapport le dit, il n'affirme pas « rien de nouveau ».
- Panne d'une personne : les autres reçoivent quand même leur rapport.
