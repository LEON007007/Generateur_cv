# Ouverture animée de la page d'accueil

**Pourquoi :** chez un nouveau visiteur, les images du défilement n'étaient pas encore là et l'animation saccadait.

**Choix du propriétaire :** le tampon « D » prend vie et imprime le logo ; lever du soleil ; entrée dès que c'est fluide ; animation complète à la première visite, courte ensuite (une fois par visite).

**Approches :** vidéo 3D préparée à l'avance (belle, mais elle-même longue à charger) ; bibliothèque three.js (environ 170 Ko de plus) ; **scène WebGL 2 sans bibliothèque (retenue)** : environ 175 Ko en tout, logo compris, suit le vrai chargement.

**Fonctionnement :**
- `intro.js` attend `douzcvIntro.progress(0 → 1)`, envoyé par `script.js` : une image sur deux du défilement, images de la page, images du guide. Au plus 5 s après le début de la scène ; ensuite le reste se charge derrière.
- Elle joue à l'arrivée sur l'accueil et à chaque rechargement ; jamais en revenant d'une autre page de douzCv, ni avec les animations réduites. Sans WebGL 2 : logo simple.
- Ni barre de chargement ni bouton (demande du propriétaire) ; la touche Échap abrège.
- Fluidité : la carte graphique est mesurée avant l'affichage pour choisir la finesse des nuages ; les images sont téléchargées pendant l'ouverture, décodées après ; les autres animations de la page sont en pause.
- Mélodie créée par le navigateur (Web Audio). Bloqué avant un geste du visiteur, le son part au premier clic ; il respecte le réglage du son du guide.
- Connexion très lente : si la scène n'est pas prête en 7 s, la page s'affiche sans elle. Le logo 3D est téléchargé avant les images.
- Logo 3D : `scripts/intro_logo.py` (Blender) produit `page_accueil/intro-logo.bin`.
