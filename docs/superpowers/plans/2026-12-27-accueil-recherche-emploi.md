# Page d'accueil centrée sur la recherche d'emploi — plan de construction

**But :** montrer dès l'arrivée que douzCv trouve des offres d'emploi à partir du CV créé.

**Conception :** `docs/superpowers/specs/2026-12-27-accueil-recherche-emploi-design.md` (approuvée le 2026-12-27).

**Méthode :** page statique, HTML et CSS seulement, avec les classes `m-*` existantes. Construction directe
dans cette session, une seule mise en ligne à la fin : une page à moitié changée n'a pas de sens en ligne.

## Règles valables partout

- Fichiers modifiés : `index.html`, `mission.css`, `mission.js` dans `douzcv-react/public/page_accueil/`. `script.js` et `style.css` intacts.
- Fichier ajouté : `douzcv-react/public/page_accueil/cv-exemple.webp` (environ 30 Ko).
- Textes au « tu ». Offres et entreprises inventées, toujours accompagnées du mot « exemple ».
- Aucun fichier supprimé.

## Tâches

- [x] **1. Haut de page.** Titre et description de la page, phrase d'introduction, quatre points de la barre,
  « Défiler » vers `#offres`.
- [x] **2. `#offres`, juste après le ruban.** CV, fil (`.m-match-threads`) et quatre offres (`.m-offer`). À l'apparition,
  le fil se dessine puis les étiquettes « Pour toi » se posent. Bouton vers `/candidatures`.
- [x] **3. Tableau de mission.** Pièces et boutons : le CV, les offres, la candidature, l'entretien. Dans `mission.js`,
  chaque étape reçoit un `href` : `/connexion` pour le CV, `/candidatures` pour les offres et la candidature.
- [x] **4. `#compatibilite`, juste après le tableau.** 87/100, atouts, trois étapes (`.m-fit-next`).
- [x] **5. Modèles, puis fin.** Trois points de lecture par les robots sous les modèles ; deux modèles par ligne sur
  téléphone. Retrait du bloc 98 %, de la scène de rue et de leurs styles dans `mission.css`.
- [x] **6. Contrôles, puis mise en ligne.**

## Contrôles (tâche 6)

| Contrôle | Résultat attendu |
|---|---|
| `npm run build` et `npm run lint` dans `douzcv-react` | Aucune erreur nouvelle |
| Photos à 320, 375, 768, 1280 px | Aucun débordement, aucun texte coupé |
| Clic sur les quatre étapes | Titre, texte et lien changent ensemble |
| « Voir les offres pour moi » sans compte | Page de connexion |
| Animations réduites | Fil et étiquettes visibles tout de suite |
| Console | Aucune erreur, aucun fichier introuvable |
| En ligne | Nouveau texte servi par Vercel et par Cloudflare |

## Points de vigilance

- Un très petit téléphone (320 px) : l'étiquette « Pour toi » ne doit pas écraser le titre de l'offre.
- Un lien direct vers `#offres` : le titre ne doit pas passer sous la barre du haut.
- Une connexion lente : la page reste lisible avant l'arrivée des polices et du CV.
