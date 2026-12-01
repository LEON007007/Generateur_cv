# Prompts des images du jeu « Licencié par SMS »

À envoyer à ChatGPT (génération d'images), **une planche à la fois**, dans **la même conversation** pour que le style reste identique.
Pour Léon (le héros), joignez à chaque fois la planche du guide (`douzcv-react/public/guide/…` ou l'image d'origine) comme référence.

Quand une planche est prête, envoyez-la-moi : je la découpe, je retire le fond vert et je range chaque image
sous son nom de fichier dans `jeu/assets/`. Le jeu l'utilise aussitôt à la place du dessin provisoire.

---

## 0. Message de départ (à envoyer une seule fois, avec la planche du guide)

```
Nous allons créer les images d'un petit jeu vidéo 2D de bagarre comique, vu de côté.
Style à respecter pour TOUTES les images : exactement celui de la planche jointe — cartoon 2D vectoriel, contours noirs
épais, couleurs en aplat avec un léger ombrage, grands yeux expressifs, proportions légèrement stylisées (tête un peu
plus grande). Ton humoristique, aucune violence réaliste : pas de sang, pas d'arme, pas de blessure ; les coups sont
des carnets et des stylos lancés, et les personnages touchés ont l'air étourdis avec des étoiles autour de la tête.
Sauf indication contraire : fond vert uni #00FF00 (sans dégradé, sans ombre au sol, sans décor), personnages entiers
de la tête aux pieds, tous à la même échelle, bien espacés, sans texte.
Réponds « OK » et attends mes demandes.
```

---

## 1. Léon, le héros — planche de 12 poses (vue de profil, tourné vers la DROITE)

```
Planche du héros : le même personnage que sur la planche jointe (même visage, lunettes dorées, barbe, crâne rasé,
costume bleu roi, chemise blanche, cravate bordeaux, pantalon noir, chaussures noires), mais vu de PROFIL 3/4 et
tourné vers la DROITE (il avance vers la droite de l'image). Grille de 4 colonnes × 3 lignes, 12 poses, même taille,
pieds alignés sur la même ligne dans chaque case :
Ligne 1 :
1. Debout, prêt au combat, poings serrés, regard déterminé
2. Marche — jambe gauche en avant
3. Marche — jambe droite en avant
4. Course, penché en avant, cravate qui flotte
Ligne 2 :
5. Lance un carnet à spirale bleu d'un grand geste du bras droit vers la droite
6. Lance une poignée de stylos en éventail vers la droite (geste des deux mains)
7. Touché : recule, grimace, petites étoiles autour de la tête
8. Furieux : poings levés, vapeur qui sort des oreilles, sourcils froncés
Ligne 3 :
9. Lit son téléphone, choqué, bouche ouverte, sourcils levés
10. Saute (genoux pliés en l'air)
11. Victoire : bras levés, grand sourire
12. Essoufflé, mains sur les genoux
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `hero-idle`, `hero-walk-1`, `hero-walk-2`, `hero-run`, `hero-throw-notebook`, `hero-throw-pens`,
`hero-hurt`, `hero-angry`, `hero-phone`, `hero-jump`, `hero-victory`, `hero-tired`.

---

## 2. Les employés envoyés par le RH — planche de 12 poses (tournés vers la GAUCHE)

```
Planche des adversaires : 3 employés de bureau différents, en style cartoon identique, tournés vers la GAUCHE
(ils avancent vers la gauche de l'image). Ils ont l'air plus ridicules que méchants. Grille 4 colonnes × 3 lignes :
Ligne 1 — « Le stagiaire » (jeune homme mince, chemise bleu clair trop grande, badge autour du cou, café à la main) :
1. Marche jambe gauche en avant   2. Marche jambe droite en avant
3. Attaque : lance son gobelet de café   4. Étourdi : yeux en spirale, étoiles autour de la tête, gobelet renversé
Ligne 2 — « La comptable » (femme, tailleur vert, chignon, gros classeur rouge sous le bras) :
5. Marche jambe gauche en avant   6. Marche jambe droite en avant
7. Attaque : frappe avec son classeur   8. Étourdie : yeux en spirale, étoiles, feuilles qui volent
Ligne 3 — « Le vigile » (grand et costaud, uniforme gris, casquette, talkie-walkie) :
9. Marche jambe gauche en avant   10. Marche jambe droite en avant
11. Attaque : charge épaule en avant   12. Étourdi : assis par terre, casquette de travers, étoiles
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `intern-walk-1`, `intern-walk-2`, `intern-attack`, `intern-dizzy`, `accountant-walk-1`, `accountant-walk-2`,
`accountant-attack`, `accountant-dizzy`, `guard-walk-1`, `guard-walk-2`, `guard-attack`, `guard-dizzy`.

---

## 3. Le RH, le boss final — planche de 8 poses (tourné vers la GAUCHE)

```
Planche du boss : « Monsieur RH », directeur des ressources humaines, quinquagénaire en costume gris anthracite trop
serré, nœud papillon rouge, lunettes rectangulaires, moustache, smartphone à la main, air hautain et un peu ridicule.
Tourné vers la GAUCHE. Grille 4 colonnes × 2 lignes :
1. Debout, bras croisés, sourire narquois
2. Envoie un SMS avec son smartphone, rictus moqueur
3. Lance une liasse de lettres de licenciement (feuilles blanches qui volent vers la gauche)
4. Lance un tampon encreur « VALIDÉ »
5. Touché : grimace, lunettes de travers, étoiles autour de la tête
6. Furieux : rouge de colère, poings sur les hanches
7. Vaincu : assis par terre, étourdi, nœud papillon défait
8. Se rend : agite un mouchoir blanc, sourire gêné
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `rh-idle`, `rh-sms`, `rh-throw-letters`, `rh-throw-stamp`, `rh-hurt`, `rh-angry`, `rh-defeated`, `rh-surrender`.

---

## 4. Objets et projectiles — planche de 12 objets

```
Planche d'objets de jeu, style cartoon identique, chaque objet centré dans sa case, vu de côté, fond vert uni #00FF00,
grille 4 colonnes × 3 lignes, aucun texte sauf indication :
1. Carnet à spirale bleu, fermé, légèrement incliné (projectile du héros)
2. Carnet à spirale rouge, fermé (projectile puissant)
3. Stylo à bille bleu, horizontal, pointe vers la droite
4. Stylo à bille rouge, horizontal, pointe vers la droite
5. Gobelet de café en carton qui vole (projectile du stagiaire)
6. Feuille de papier « lettre de licenciement » pliée qui vole (projectile du boss)
7. Tampon encreur rouge (projectile du boss)
8. Tasse de café fumante (bonus : redonne de la vie)
9. Paquet de carnets neufs ficelés (bonus : recharge de carnets)
10. Trousse remplie de stylos (bonus : recharge de stylos)
11. Petite étoile jaune d'étourdissement
12. Cœur rouge cartoon (vie)
```

Fichiers : `notebook`, `notebook-red`, `pen`, `pen-red`, `coffee-cup`, `letter`, `stamp`, `coffee`, `notebooks-pack`,
`pen-case`, `star`, `heart`.

---

## 5. Décors (un décor par image, format paysage 16:9, SANS fond vert)

### 5.1 La maison, le matin
```
Décor de jeu 2D, même style cartoon, format paysage 16:9, sans personnage : la cuisine-salle à manger d'une famille de
classe moyenne à Douala au petit matin, lumière dorée par la fenêtre, table avec petit-déjeuner (pain, thé, bouillie),
dessins d'enfants au mur, couleurs chaudes. Aucun texte.
```
Fichier : `bg-home`

### 5.2 La rue jusqu'à l'entreprise (niveau à défilement)
```
Décor de jeu 2D à défilement horizontal, même style cartoon, format très large 3:1 (par ex. 3072 × 1024), sans
personnage : une rue animée d'un quartier d'affaires de Douala le matin — trottoir au premier plan sur toute la
largeur (le sol où marchent les personnages occupe le tiers inférieur), immeubles de bureaux, palmiers, panneaux de
boutiques sans texte lisible, taxis jaunes garés ; à l'extrémité DROITE, l'entrée vitrée d'un grand immeuble
d'entreprise moderne. Les deux bords gauche et droit doivent pouvoir se raccorder. Aucun texte.
```
Fichier : `bg-street`

### 5.3 Le hall de l'entreprise (combat final)
```
Décor de jeu 2D, même style cartoon, format paysage 16:9, sans personnage : le hall d'accueil d'une grande entreprise,
sol en marbre, comptoir d'accueil, plantes vertes, ascenseurs au fond, grande porte « RH » (seul texte autorisé :
« RH » sur la porte), lumière froide de bureau. Le sol occupe le tiers inférieur.
```
Fichier : `bg-lobby`

### 5.4 Le hall, version « arène de combat » (remplace 5.3)
Le hall actuel est vu en diagonale avec un comptoir au premier plan : les personnages semblent flotter
devant le décor. Cette version est vue de face, avec un grand sol dégagé où ils marchent naturellement.
```
Décor de jeu vidéo 2D de bagarre à défilement horizontal (beat'em up), même style cartoon que les images précédentes
(contours noirs épais, couleurs en aplat, léger ombrage), format paysage 16:9 (1920 × 1080), SANS AUCUN personnage.
Le hall d'accueil de l'entreprise « BigCorp » à Douala, vu parfaitement DE FACE, de profil comme une scène de théâtre :
— Le SOL commence à 60 % de la hauteur de l'image et descend jusqu'en bas : grand sol de marbre clair, dégagé, sans
  aucun meuble, plante ni objet dessus, avec des joints de dalles horizontaux et parallèles et des reflets doux.
  C'est la zone où marchent les personnages : elle doit rester entièrement vide.
— Le MUR DU FOND occupe le haut de l'image (0 à 60 %), parallèle à l'écran, de gauche à droite :
  un comptoir d'accueil collé au mur à gauche avec deux écrans éteints, trois portes d'ascenseur métalliques au centre,
  un grand logo « BIGCORP » doré au-dessus des ascenseurs, des plantes vertes en pots alignées contre le mur,
  et à droite une grande porte en bois et verre avec une plaque « RH ».
— Plafond avec néons et spots, grandes baies vitrées en haut laissant voir les immeubles de Douala.
— Lumière froide de bureau, ambiance un peu oppressante (c'est l'antre du méchant), couleurs bleu-gris et doré.
— Rien au premier plan ; rien qui coupe le sol ; perspective frontale (lignes du mur horizontales, pas de point de fuite
  sur le côté).
Seuls textes autorisés : « BIGCORP » et « RH ».
```
Fichier : `bg-lobby` (je le recadre et je l'aligne sur la zone de déplacement du jeu).

---

## 6. Scènes de l'histoire (illustrations plein écran, format 16:9, SANS fond vert)

### 6.1 Le réveil en famille
```
Illustration plein écran, même style cartoon, 16:9 : Léon (personnage de la planche jointe, en chemise blanche et
pantalon, sans veste) prend le petit-déjeuner dans la cuisine (décor de la maison), souriant, avec sa femme (élégante,
pagne coloré, foulard assorti) et leurs deux enfants (une fille de 8 ans avec des tresses, un garçon de 5 ans) qui
rient. Ambiance chaleureuse du matin. Aucun texte.
```
Fichier : `scene-morning`

### 6.2 Le SMS
```
Illustration plein écran, même style cartoon, 16:9 : gros plan sur Léon qui regarde son téléphone, choqué, la tasse de
thé qui tombe de sa main ; derrière lui, sa femme et les enfants le regardent, inquiets. L'écran du téléphone n'est pas
visible (je l'afficherai moi-même dans le jeu). Aucun texte.
```
Fichier : `scene-sms`

### 6.3 La colère
```
Illustration plein écran, même style cartoon, 16:9 : Léon, en costume bleu roi, sort de chez lui d'un pas décidé,
furieux, vapeur qui sort des oreilles, un sac rempli de carnets et de stylos en bandoulière ; sa femme et ses enfants à
la porte lui font des signes d'encouragement. Ton comique. Aucun texte.
```
Fichier : `scene-angry`

### 6.4 La fin
```
Illustration plein écran, même style cartoon, 16:9 : dans le hall de l'entreprise, le RH (personnage de la planche du
boss) se rend, gêné, et tend à Léon une feuille ; Léon, victorieux mais calme, tient un CV tout neuf ; autour, les
employés étourdis se relèvent en riant. Ambiance de fin heureuse et comique. Aucun texte.
```
Fichier : `scene-ending`

---

## Ordre conseillé

1. Message de départ (0) + planche du héros (1) — c'est la plus importante.
2. Planche des employés (2), puis du boss (3), puis des objets (4).
3. Décors (5) puis scènes de l'histoire (6).

Si un personnage change d'apparence d'une case à l'autre, redemandez la case seule :
« Même personnage, même style, case n° 7 uniquement, fond vert uni #00FF00 ».
