# Pico Aventure : jeu de plateforme jouable dans Blender

Un jeu de plateforme 2.5D original, construit et joué **entièrement dans Blender** (4.2+, testé avec la 5.3), sans moteur externe.

![Aperçu](apercu.png)

## Lancer le jeu

**Option 1 : le fichier prêt à jouer**
1. Ouvre `pico_aventure.blend` dans Blender et clique sur **Allow Execution** (autoriser les scripts).
2. Dans la vue 3D, appuie sur **N**, va dans l'onglet **Jeu**, puis clique sur **Jouer**.

**Option 2 : depuis le script**
1. Dans Blender, va dans l'onglet *Scripting*, ouvre `pico_aventure.py`, puis clique sur **Run Script**.
2. Vue 3D, **N**, onglet **Jeu**, **Jouer** (ou F3, puis « Pico : Jouer »).

Pour régénérer le `.blend` en ligne de commande :

```bash
blender -b -P pico_aventure.py -- --save pico_aventure.blend
```

## Commandes

| Touche | Action |
|---|---|
| Flèches / Q-D | se déplacer |
| Espace / Haut / Z | sauter (maintenir = sauter plus haut) |
| Maj | courir |
| P | pause |
| R | recommencer |
| Échap | quitter (la scène est remise en état) |

## Contenu

- **Pico** : le héros, une boule turquoise avec une écharpe jaune.
- **Ronces** : des ennemis violets à épines. Saute dessus pour les écraser, mais évite de les toucher sur le côté.
- **Caisses à rune** : frappe-les par en dessous pour faire sortir une gemme.
- Une plateforme mobile, des piliers, un escalier, des trous, une lanterne qui sert de point de passage et un drapeau d'arrivée.
- Un HUD qui affiche les gemmes, les vies et le chrono, plus des écrans de victoire et de défaite.

## Fonctionnement technique

- `construire_niveau()` crée tout le niveau (maillages bmesh, matériaux, caméra, lumière). Chaque objet reçoit une propriété `pico_type`.
- La classe `Jeu` contient la physique (collisions AABB, gravité, saut variable, *coyote time*) sans dépendre de l'interface, ce qui permet de la tester sans fenêtre.
- `PICO_OT_jouer` est un opérateur modal : un timer à 60 Hz et les touches du clavier font avancer le jeu, et le HUD est dessiné avec `blf`.
- Le script est intégré au `.blend` (bloc de texte enregistré), donc le jeu fonctionne dès l'ouverture du fichier.

Pour modifier le niveau, change les listes dans `construire_niveau()` (segments de sol, positions des gemmes, ennemis…), puis clique sur **Reconstruire le niveau**.
