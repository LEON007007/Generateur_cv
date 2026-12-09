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

# Version longue (voir `SCENARIO.md`) — planches 7 à 13

Même conversation ChatGPT que pour les planches 1 à 6, pour garder exactement le même style. Pour les personnages déjà
dessinés (Léon, Kévin, Mme Ngo, Roger, Monsieur RH), **joignez leur ancienne planche** comme référence de visage et de
tenue.

---

## 7. La Directrice générale — planche de 6 poses (tournée vers la GAUCHE)

```
Planche d'un nouveau personnage, même style cartoon que les planches précédentes : « Mme Ekambi », Directrice générale
de BigCorp, femme d'une cinquantaine d'années, élégante et calme, tailleur-pantalon bordeaux, chemisier blanc, cheveux
courts grisonnants coupés court, petites lunettes dorées, collier discret. Elle inspire le respect, pas la peur.
Tournée vers la GAUCHE, entière de la tête aux pieds. Grille 3 colonnes × 2 lignes :
1. Debout, mains jointes devant elle, air attentif
2. Bras croisés, sourcil levé, sceptique
3. Surprise : recule légèrement, main sur la poitrine
4. Regarde l'écran de son téléphone, visage grave
5. Pointe fermement l'index vers la gauche (elle renvoie quelqu'un), expression sévère mais digne
6. Applaudit en souriant
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `ceo-idle`, `ceo-arms`, `ceo-surprised`, `ceo-phone`, `ceo-point`, `ceo-clap`.

---

## 8. Les consultants — planche de 8 poses (tournés vers la GAUCHE)

```
Planche de nouveaux adversaires, même style cartoon : deux « consultants » engagés par le RH, plus ridicules que
méchants, tournés vers la GAUCHE (ils avancent vers la gauche de l'image). Grille 4 colonnes × 2 lignes :
Ligne 1 — « Le consultant » (homme très mince, costume gris clair impeccable, cheveux gominés, oreillette sans fil,
tablette à la main, sourire commercial figé) :
1. Marche jambe gauche en avant   2. Marche jambe droite en avant
3. Attaque : lance un épais rapport relié en spirale   4. Étourdi : yeux en spirale, étoiles, tablette qui tombe
Ligne 2 — « La consultante » (femme, tailleur gris foncé, chignon serré, lunettes à grosse monture noire, ordinateur
portable sous le bras) :
5. Marche jambe gauche en avant   6. Marche jambe droite en avant
7. Attaque : lance un rapport relié en spirale   8. Étourdie : yeux en spirale, étoiles, feuilles de graphiques qui volent
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `consultant-walk-1`, `consultant-walk-2`, `consultant-attack`, `consultant-dizzy`,
`consultante-walk-1`, `consultante-walk-2`, `consultante-attack`, `consultante-dizzy`.

---

## 9. Les alliés et les nouvelles poses de Léon — planche de 8 poses

```
Planche de poses supplémentaires pour des personnages DÉJÀ dessinés (planches jointes) : même visage, même tenue,
même style. Grille 4 colonnes × 2 lignes, tous à la même échelle :
Ligne 1 — les alliés, tournés vers la GAUCHE :
1. La comptable (tailleur vert, chignon) tient un grand parapluie noir ouvert, air bienveillant
2. La comptable tend une clé USB vers la gauche, regard déterminé
3. Le stagiaire (chemise bleu clair trop grande, badge), trempé par la pluie, cheveux collés, brandit fièrement son
   téléphone vers la gauche
4. Le vigile (uniforme gris, casquette) fait un clin d'œil et montre un trousseau de clés
Ligne 2 — Léon (lunettes dorées, barbe, crâne rasé, costume bleu roi, cravate bordeaux), tourné vers la DROITE :
5. Assis par terre sur le trottoir, abattu, épaules basses, costume trempé par la pluie, sac vide à côté de lui
6. Debout, regarde avec émotion un petit dessin d'enfant qu'il tient à deux mains, léger sourire
7. Montre une feuille de papier vers la droite d'un geste assuré, l'air sûr de lui (« la preuve »)
8. Marche joyeusement en portant un énorme sac de beignets et deux cartables d'enfant
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `ngo-umbrella`, `ngo-usb`, `intern-wet`, `guard-keys`, `hero-sit-rain`, `hero-drawing`, `hero-proof`,
`hero-donuts`.

---

## 10. Monsieur RH — 6 poses en plus (tourné vers la GAUCHE)

```
Planche de poses supplémentaires pour « Monsieur RH » (planche jointe : costume gris anthracite trop serré, nœud
papillon rouge, lunettes rectangulaires, moustache). Même visage, même tenue, même style, tourné vers la GAUCHE.
Grille 3 colonnes × 2 lignes :
1. Fait tourner une clé USB entre ses doigts, sourire de méchant satisfait
2. Glisse des feuilles dans un broyeur de documents posé à côté de lui, air faussement désolé
3. Fait une présentation : montre un écran derrière lui avec une télécommande, très fier
4. Furieux, tamponne frénétiquement dans le vide avec un tampon encreur dans chaque main
5. Brandit son smartphone au-dessus de sa tête avec un rire diabolique (il va envoyer un SMS à tout le monde)
6. Chez lui, en pyjama rayé et pantoufles, assis devant un ordinateur portable, l'air abattu
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `rh-usb`, `rh-shredder`, `rh-present`, `rh-stamp-rage`, `rh-phone-final`, `rh-pajamas`.

---

## 11. Nouveaux objets — planche de 8 objets

```
Planche d'objets de jeu, style cartoon identique, chaque objet centré dans sa case, fond vert uni #00FF00,
grille 4 colonnes × 2 lignes :
1. Une feuille de papier blanc couverte de schémas et de notes manuscrites, avec un trombone (page de projet)
2. Une clé USB bleue avec un petit porte-clés en forme d'arbre (baobab)
3. Un dessin d'enfant au feutre sur une feuille un peu froissée : un papa super-héros en costume bleu et cravate
   rouge, avec une cape, un soleil et des cœurs (aucun texte)
4. Un badge visiteur blanc avec un cordon rouge (aucun texte lisible)
5. Un épais rapport relié en spirale, couverture grise, qui vole (projectile des consultants)
6. Une grosse empreinte de tampon rouge au sol, vue légèrement de dessus, avec le mot « LICENCIÉ » (seul texte autorisé)
7. Un parapluie noir fermé
8. Un grand sac en papier débordant de beignets dorés
```

Fichiers : `page-baobab`, `usb-key`, `drawing`, `badge`, `report`, `stamp-floor`, `umbrella`, `donuts-bag`.

---

## 12. Nouveaux décors (un décor par image, format paysage 16:9, SANS fond vert)

Même règle que le hall en version « arène » (5.4) : vu **de face**, le sol commence à 60 % de la hauteur et reste
**entièrement vide**, rien au premier plan.

### 12.1 L'open space du 3e étage (niveau 3)
```
Décor de jeu vidéo 2D de bagarre à défilement horizontal, même style cartoon (contours noirs épais, couleurs en aplat,
léger ombrage), format paysage 16:9 (1920 × 1080), SANS AUCUN personnage. L'open space du 3e étage de l'entreprise
« BigCorp » à Douala, vu parfaitement DE FACE comme une scène de théâtre :
— Le SOL commence à 60 % de la hauteur et descend jusqu'en bas : moquette gris-bleu, dégagée, sans aucun objet dessus.
— Le MUR DU FOND (0 à 60 %), parallèle à l'écran : rangées de bureaux collés au mur avec écrans d'ordinateur, chaises
  de bureau, plantes vertes, une photocopieuse à gauche, une machine à café à droite, un tableau blanc avec des
  post-it de couleur (sans texte lisible), grandes fenêtres sur les immeubles de Douala.
— Lumière de midi, néons au plafond, ambiance de bureau animée mais désertée.
— Perspective frontale, rien qui coupe le sol. Aucun texte.
```
Fichier : `bg-office`

### 12.2 Le parking souterrain (niveau 4)
```
Décor de jeu vidéo 2D de bagarre à défilement horizontal, même style cartoon, format paysage 16:9 (1920 × 1080), SANS
AUCUN personnage. Le parking souterrain de BigCorp, vu parfaitement DE FACE :
— Le SOL commence à 60 % de la hauteur : béton gris avec des lignes de places de parking jaunes, dégagé, sans voiture
  ni objet dessus.
— Le FOND (0 à 60 %) : mur de béton avec piliers numérotés (sans texte lisible), voitures de direction noires garées
  contre le mur, tuyaux au plafond, néons blancs dont un qui clignote, à droite les portes métalliques d'un ascenseur de
  service éclairées d'une lumière verte.
— Ambiance nocturne et tendue, tons bleu-vert froids, flaques d'eau qui reflètent les néons.
— Perspective frontale, rien qui coupe le sol. Aucun texte.
```
Fichier : `bg-parking`

### 12.3 La salle du conseil au 12e étage (boss final)
```
Décor de jeu vidéo 2D de bagarre, même style cartoon, format paysage 16:9 (1920 × 1080), SANS AUCUN personnage.
La salle du conseil au 12e étage de BigCorp, vue parfaitement DE FACE :
— Le SOL commence à 60 % de la hauteur : parquet sombre et brillant, dégagé (la grande table a été poussée contre le
  mur du fond), aucun objet dessus.
— Le FOND (0 à 60 %) : une longue table de réunion en bois contre le mur avec des fauteuils en cuir, au centre un
  grand écran de présentation allumé montrant un schéma d'usine et un arbre baobab (sans texte), de chaque côté
  d'immenses baies vitrées sur la ville de Douala et le fleuve Wouri en plein après-midi.
— Lumière chaude et dorée, ambiance solennelle de grand final.
— Perspective frontale, rien qui coupe le sol. Aucun texte.
```
Fichier : `bg-boardroom`

### 12.4 La maison, le soir
```
Décor de jeu 2D, même style cartoon, format paysage 16:9, sans personnage : la même cuisine-salle à manger que le décor
de la maison du matin (image jointe), mais le soir : lumière chaude des lampes, guirlandes lumineuses, table mise pour
une fête avec des assiettes de beignets, nuit étoilée par la fenêtre. Aucun texte.
```
Fichier : `bg-home-night`

---

## 13. Nouvelles scènes de l'histoire (illustrations plein écran, format 16:9, SANS fond vert)

### 13.1 Le deuxième SMS (le vol)
```
Illustration plein écran, même style cartoon, 16:9 : dans la cuisine, gros plan sur Léon (personnage de la planche
jointe, en chemise blanche) qui lit son téléphone, les yeux écarquillés de colère, la mâchoire serrée, de la vapeur
commence à sortir de ses oreilles ; sa femme, derrière lui, pose une main sur son épaule. L'écran du téléphone n'est
pas visible. Ton dramatique mais toujours cartoon. Aucun texte.
```
Fichier : `scene-kevin-sms`

### 13.2 Le piège de l'ascenseur
```
Illustration plein écran, même style cartoon, 16:9, vue depuis l'intérieur d'un ascenseur : les portes s'ouvrent sur
Monsieur RH (planche jointe) qui sourit méchamment en agitant trois feuilles de papier, entouré de six vigiles en
uniforme gris, bras croisés. Au premier plan, de dos, la silhouette de Léon en costume bleu roi. Lumière froide,
ambiance de piège. Aucun texte.
```
Fichier : `scene-elevator`

### 13.3 Sous la pluie (le moment le plus sombre)
```
Illustration plein écran, même style cartoon, 16:9 : Léon, en costume bleu roi trempé, est assis seul sur le trottoir
devant l'immense façade de verre de BigCorp, sous une pluie tropicale battante, la tête basse, son sac vide à côté de
lui. Il tient dans sa main un petit dessin d'enfant à l'abri de la pluie. Tons gris-bleu, seule touche de couleur : le
dessin. Émouvant mais pas sinistre. Aucun texte.
```
Fichier : `scene-rain`

### 13.4 L'irruption dans la salle du conseil
```
Illustration plein écran, même style cartoon, 16:9 : Léon ouvre en grand la double porte de la salle du conseil, l'air
déterminé, une clé USB à la main, avec derrière lui la comptable, le stagiaire et le vigile (planches jointes). Dans la
salle, Monsieur RH est figé devant l'écran de présentation, bouche bée, et la Directrice (planche de Mme Ekambi) se
retourne, surprise, ainsi que des cadres assis autour de la table. Moment de grand coup de théâtre. Aucun texte.
```
Fichier : `scene-boardroom`

### 13.5 Après le générique
```
Illustration plein écran, même style cartoon, 16:9 : le soir, dans un salon chic mais vide, Monsieur RH (planche
jointe) en pyjama rayé, assis sur son canapé, fixe son téléphone avec une tête effarée, la bouche grande ouverte, ses
lunettes qui glissent. L'écran du téléphone n'est pas visible. Ton comique de revanche. Aucun texte.
```
Fichier : `scene-postcredit`

---

# Mouvements — planches 14 à 21

But : des mouvements plus fluides. Jusqu'ici, la marche n'a que 2 images et les coups de Léon empruntent ses poses de lancer.
Ces planches donnent une **marche en 6 temps** à chaque personnage qui se bat, et **8 coups en 3 temps** à Léon
(armer, frapper, revenir) : direct, cross, crochet, uppercut ; coup de pied de face, balayette, circulaire, sauté. Le jeu les utilise automatiquement dès qu'elles sont découpées ; je remets aussi chaque
image à la bonne taille pour que le personnage ne grandisse pas en changeant de pose.

**Une planche par conversation** : les personnages restent plus fidèles. Joignez toujours les images de référence
indiquées (chemins depuis la racine du projet).

**Le cycle de marche en 6 temps** (repris dans les prompts) :
1. contact : jambe avant posée, talon au sol, jambes écartées ;
2. appui : le corps descend, genou avant fléchi ;
3. passage : jambe arrière qui passe sous le corps, corps au plus haut ;
4. contact de l'autre jambe ;
5. appui de l'autre jambe ;
6. passage de l'autre jambe.
Les bras se balancent à l'opposé des jambes.

### Message à envoyer en premier, dans chaque nouvelle conversation (avec les images de référence)

```
Nous créons des planches d'animation pour un jeu vidéo 2D de bagarre comique, vu de côté.
Style : exactement celui des images jointes — cartoon 2D vectoriel, contours noirs épais, couleurs en aplat avec léger
ombrage, grands yeux expressifs. Le personnage doit rester IDENTIQUE aux images jointes (visage, coiffure, vêtements,
couleurs, proportions) dans toutes les cases. Les coups de poing et de pied sont permis, façon dessin animé : pas de sang,
pas de blessure, pas d'arme. Fond vert uni #00FF00 (sans dégradé, sans ombre au sol, sans décor), personnage entier
de la tête aux pieds, même échelle dans toutes les cases, pieds alignés sur la même ligne horizontale, cases bien
espacées, aucun texte, aucun chiffre, aucune onomatopée.
Réponds « OK » et attends ma demande.
```

---

## 14. Léon — marche et course — 8 poses (tourné vers la DROITE)

Images de référence : `jeu/assets/hero-idle.png`, `jeu/assets/hero-walk-1.png`, `jeu/assets/hero-run.png`

```
Planche de Léon (images jointes), vu de profil 3/4, tourné vers la DROITE. Grille 4 colonnes × 2 lignes.
Ligne 1 et début de ligne 2 : un cycle de marche complet en 6 images, d'un pas décidé, poings serrés :
1. contact, jambe gauche devant, talon posé
2. appui sur la jambe gauche, corps qui descend
3. passage : jambe droite sous le corps, corps au plus haut
4. contact, jambe droite devant, talon posé
5. appui sur la jambe droite, corps qui descend
6. passage : jambe gauche sous le corps, corps au plus haut
Fin de ligne 2 :
7. course, jambe gauche loin devant, penché en avant, cravate qui flotte
8. course, jambe droite loin devant, les deux pieds presque en l'air
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `hero-step-1` à `hero-step-6`, `hero-run-1`, `hero-run-2`.

## 15. Léon — coups de poing — 12 poses (tourné vers la DROITE)

Images de référence : `jeu/assets/hero-idle.png`, `jeu/assets/hero-throw-notebook.png`

```
Planche de Léon (images jointes), vu de profil 3/4, tourné vers la DROITE, en garde de boxeur comique.
Grille 4 colonnes × 3 lignes = 4 coups de poing, chacun décomposé en 3 images : armer, frapper, revenir.
Les 3 images d'un même coup sont sur la même COLONNE, de haut en bas.
Colonne 1 — DIRECT (jab, bras avant) :
  ligne 1 : arme le poing avant, coude replié, petit recul des épaules
  ligne 2 : frappe, bras avant tendu droit vers la droite, l'autre poing près du menton, petit pas en avant
  ligne 3 : revient en garde, les deux poings devant le visage
Colonne 2 — CROSS (bras arrière, coup droit puissant) :
  ligne 1 : poids sur la jambe arrière, poing arrière armé près de l'oreille
  ligne 2 : frappe, bras arrière tendu vers la droite, épaule et hanche qui pivotent, talon arrière levé
  ligne 3 : revient en garde
Colonne 3 — CROCHET (hook, coup circulaire à hauteur du visage) :
  ligne 1 : coude levé à l'horizontale, bras en équerre, buste tourné vers l'arrière
  ligne 2 : frappe, bras en équerre qui balaie vers la droite, tout le buste qui tourne
  ligne 3 : fin du mouvement, buste encore tourné, revient en garde
Colonne 4 — UPPERCUT (coup de bas en haut) :
  ligne 1 : s'accroupit, genoux fléchis, poing arrière descendu près de la hanche
  ligne 2 : frappe vers le haut, poing qui monte au-dessus de sa tête, jambes qui se tendent, pieds presque décollés
  ligne 3 : retombe en garde, poing encore levé, petit sourire satisfait
Fond vert uni #00FF00, aucun texte.
```

Fichiers (par colonne) : `hero-jab-1` à `-3`, `hero-cross-1` à `-3`, `hero-hook-1` à `-3`, `hero-uppercut-1` à `-3`.

## 15 bis. Léon — coups de pied — 12 poses (tourné vers la DROITE)

Images de référence : `jeu/assets/hero-idle.png`, `jeu/assets/hero-jump.png`

```
Planche de Léon (images jointes), vu de profil 3/4, tourné vers la DROITE.
Grille 4 colonnes × 3 lignes = 4 coups de pied, chacun décomposé en 3 images : armer, frapper, revenir.
Les 3 images d'un même coup sont sur la même COLONNE, de haut en bas.
Colonne 1 — COUP DE PIED DE FACE (pied tendu à hauteur de ceinture) :
  ligne 1 : genou levé haut devant lui, bras écartés pour l'équilibre
  ligne 2 : frappe, jambe tendue vers la droite, semelle en avant, buste légèrement en arrière
  ligne 3 : repose la jambe, revient en garde
Colonne 2 — BALAYETTE (coup de pied bas, au ras du sol) :
  ligne 1 : s'accroupit, une main près du sol
  ligne 2 : frappe, jambe tendue au ras du sol qui balaie vers la droite, corps très bas
  ligne 3 : se relève en garde
Colonne 3 — COUP DE PIED CIRCULAIRE (roundhouse, haut, en pivotant) :
  ligne 1 : pivote sur la jambe d'appui, genou levé sur le côté, dos à moitié tourné
  ligne 2 : frappe, jambe tendue à l'horizontale à hauteur de tête vers la droite, bras écartés, cravate qui vole
  ligne 3 : repose la jambe en tournant, revient en garde
Colonne 4 — COUP DE PIED SAUTÉ :
  ligne 1 : élan, accroupi, bras en arrière, prêt à bondir
  ligne 2 : en l'air, jambe avant tendue vers la droite, jambe arrière repliée, veste et cravate qui flottent
  ligne 3 : réception, un genou fléchi, une main près du sol, regard déterminé
Fond vert uni #00FF00, aucun texte.
```

Fichiers (par colonne) : `hero-frontkick-1` à `-3`, `hero-lowkick-1` à `-3`, `hero-roundhouse-1` à `-3`, `hero-flykick-1` à `-3`.

---

Les 5 planches suivantes ont toutes la même grille (4 colonnes × 2 lignes, personnage tourné vers la **GAUCHE**) :
cases 1 à 6, le cycle de marche ; case 7, **touché** (recule vers la droite, buste en arrière, grimace comique, une
petite étoile près de la tête) ; case 8, **renversé** par un coup de pied (tombe assis en arrière, jambes en l'air,
étoiles autour de la tête).

## 16. Kévin, le stagiaire — 8 poses

Images de référence : `jeu/assets/intern-walk-1.png`, `jeu/assets/intern-attack.png`

```
Planche de Kévin, le stagiaire (images jointes), tourné vers la GAUCHE, avec son gobelet de café à la main.
Grille 4 colonnes × 2 lignes.
Cases 1 à 6 : cycle de marche complet, démarche nonchalante et un peu maladroite (épaules tombantes, le café qui
manque de déborder) : 1 contact jambe gauche devant, 2 appui, 3 passage, 4 contact jambe droite devant, 5 appui,
6 passage.
Case 7 : touché, recule vers la droite, le café qui gicle hors du gobelet, grimace comique, une petite étoile.
Case 8 : renversé, tombé assis en arrière, jambes en l'air, gobelet qui vole, étoiles autour de la tête.
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `intern-step-1` à `intern-step-6`, `intern-hit`, `intern-down`.

## 17. Mme Ngo, la comptable — 8 poses

Images de référence : `jeu/assets/accountant-walk-1.png`, `jeu/assets/accountant-attack.png`

```
Planche de Mme Ngo, la comptable (images jointes), tournée vers la GAUCHE, son classeur rouge sous le bras.
Grille 4 colonnes × 2 lignes.
Cases 1 à 6 : cycle de marche complet, démarche pressée et sèche, petits pas sur talons, menton levé :
1 contact jambe gauche devant, 2 appui, 3 passage, 4 contact jambe droite devant, 5 appui, 6 passage.
Case 7 : touchée, recule vers la droite, lunettes de travers, feuilles qui s'échappent du classeur.
Case 8 : renversée, tombée assise en arrière, feuilles qui volent, étoiles autour de la tête.
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `accountant-step-1` à `accountant-step-6`, `accountant-hit`, `accountant-down`.

## 18. Roger, le vigile — 8 poses

Images de référence : `jeu/assets/guard-walk-1.png`, `jeu/assets/guard-attack.png`

```
Planche de Roger, le vigile (images jointes), tourné vers la GAUCHE.
Grille 4 colonnes × 2 lignes.
Cases 1 à 6 : cycle de marche complet, démarche lourde et sûre de lui, épaules qui roulent, torse bombé :
1 contact jambe gauche devant, 2 appui (le corps s'enfonce nettement), 3 passage, 4 contact jambe droite devant,
5 appui, 6 passage.
Case 7 : touché, recule vers la droite, casquette qui saute, grimace comique, une petite étoile.
Case 8 : renversé, tombé assis en arrière, casquette par terre, étoiles autour de la tête.
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `guard-step-1` à `guard-step-6`, `guard-hit`, `guard-down`.

## 19. Le consultant — 8 poses

Images de référence : `jeu/assets/consultant-walk-1.png`, `jeu/assets/consultant-attack.png`

```
Planche du consultant (images jointes), costume gris, tablette à la main, tourné vers la GAUCHE.
Grille 4 colonnes × 2 lignes.
Cases 1 à 6 : cycle de marche complet, démarche arrogante, regard sur sa tablette, menton haut :
1 contact jambe gauche devant, 2 appui, 3 passage, 4 contact jambe droite devant, 5 appui, 6 passage.
Case 7 : touché, recule vers la droite, tablette qui glisse des mains, grimace comique, une petite étoile.
Case 8 : renversé, tombé assis en arrière, tablette en l'air, étoiles autour de la tête.
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `consultant-step-1` à `consultant-step-6`, `consultant-hit`, `consultant-down`.

## 20. La consultante — 8 poses

Images de référence : `jeu/assets/consultante-walk-1.png`, `jeu/assets/consultante-attack.png`

```
Planche de la consultante (images jointes), tailleur gris, ordinateur portable sous le bras, tournée vers la GAUCHE.
Grille 4 colonnes × 2 lignes.
Cases 1 à 6 : cycle de marche complet, démarche rapide et assurée, talons, regard froid :
1 contact jambe gauche devant, 2 appui, 3 passage, 4 contact jambe droite devant, 5 appui, 6 passage.
Case 7 : touchée, recule vers la droite, lunettes de travers, feuilles qui s'envolent, une petite étoile.
Case 8 : renversée, tombée assise en arrière, ordinateur qui vole, étoiles autour de la tête.
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `consultante-step-1` à `consultante-step-6`, `consultante-hit`, `consultante-down`.

## 21. Monsieur RH — 8 poses (tourné vers la GAUCHE)

Images de référence : `jeu/assets/rh-idle.png`, `jeu/assets/rh-angry.png`

```
Planche de Monsieur RH (images jointes), tourné vers la GAUCHE.
Grille 4 colonnes × 2 lignes.
Cases 1 à 6 : cycle de marche complet, démarche de petit chef satisfait, ventre en avant, une enveloppe à la main :
1 contact jambe gauche devant, 2 appui, 3 passage, 4 contact jambe droite devant, 5 appui, 6 passage.
Case 7 : touché par un coup de pied, recule vers la droite, cravate et lunettes de travers.
Case 8 : prend son élan pour charger, penché en avant, un tampon brandi, regard furieux.
Fond vert uni #00FF00, aucun texte.
```

Fichiers : `rh-step-1` à `rh-step-6`, `rh-kicked`, `rh-charge`.

---

## Ordre conseillé

1. Message de départ (0) + planche du héros (1) — c'est la plus importante.
2. Planche des employés (2), puis du boss (3), puis des objets (4).
3. Décors (5) puis scènes de l'histoire (6).
4. Version longue : la Directrice (7) et les consultants (8) en premier, car sans eux les niveaux 4 et 5 ne sont pas
   jouables. Ensuite les décors (12), puis les poses en plus (9, 10), les objets (11), et les scènes (13) en dernier.
5. Mouvements : les coups de Léon (15 et 15 bis) d'abord, puis sa marche (14), puis les adversaires (16 à 20) et Monsieur RH (21).

Si un personnage change d'apparence d'une case à l'autre, redemandez la case seule :
« Même personnage, même style, case n° 7 uniquement, fond vert uni #00FF00 ».
