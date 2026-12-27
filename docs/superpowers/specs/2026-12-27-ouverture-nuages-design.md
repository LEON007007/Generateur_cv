# Ouverture animée de la page d'accueil

**Pourquoi :** chez un nouveau visiteur, les images du défilement n'étaient pas encore là et l'animation saccadait.

**Choix du propriétaire :** le tampon « D » prend vie et imprime le logo ; lever du soleil ; entrée dès que c'est fluide ; animation complète à la première visite, courte ensuite (une fois par visite).

**Approches :** vidéo 3D préparée à l'avance (belle, mais elle-même longue à charger) ; bibliothèque three.js (environ 170 Ko de plus) ; **scène WebGL 2 sans bibliothèque (retenue)** : environ 175 Ko en tout, logo compris, suit le vrai chargement.

**Fonctionnement :**
- `intro.js` attend `douzcvIntro.progress(0 → 1)`, envoyé par `script.js` : une image sur deux du défilement, images de la page, images du guide. Au plus 5 s après le début de la scène ; ensuite le reste se charge derrière.
- Pas d'ouverture : animations réduites, lien vers une section, déjà vue pendant la visite. Sans WebGL 2 : logo simple.
- Appareil lent : nuages calculés plus petits. Bouton « Passer » et touche Échap.
- Logo 3D : `scripts/intro_logo.py` (Blender) produit `page_accueil/intro-logo.bin`.
