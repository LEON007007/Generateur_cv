# Page d'accueil : la recherche d'emploi au premier plan — conception

## Pourquoi

Demande de l'utilisateur : mettre en avant le cœur de l'application, « la recherche d'emploi avec le CV
généré ». Aujourd'hui la page parle de modèles, de lettre et de PDF ; la recherche d'offres, le test de
compatibilité, l'envoi et le suivi n'apparaissent que dans la vidéo.

## Objectifs

- En arrivant, un visiteur comprend : « je crée mon CV, et il me trouve des offres ».
- La recherche d'emploi est visible dès l'écran d'accueil, puis montrée juste après, avant la vidéo.
- La page dit clairement qu'il faut un compte et un CV enregistré pour voir les vraies offres.
- Tout le texte est au « tu » (la page mélange « tu » et « vous »).
- La page reste propre sur téléphone et n'a jamais de défilement horizontal.

## Hors périmètre

- Aucun changement dans l'application, sur le serveur, dans la base ou dans la vidéo.
- Pas de nouveau style : couleurs, polices, punaises, fil et tampons existants.
- Pas de nouvelle bibliothèque.

## À ne pas faire

- Présenter les offres d'exemple comme de vraies offres, ou utiliser le nom d'une vraie entreprise.
- Promettre un emploi, un nombre d'offres ou un taux de réussite.
- Supprimer des fichiers (les images de la scène de rue restent dans le dépôt).

## Approches étudiées

| Approche | Avantages | Inconvénients | Choix |
|---|---|---|---|
| A. Offres d'exemple, marquées comme telles | Rapide, toujours remplie, rien à changer côté serveur | Moins convaincant que du réel | **Retenue par l'utilisateur** |
| B. Vraies offres récentes | Preuve directe | Accès public à ouvrir et à limiter ; liste vieille ou vide sans recherche récente | Écartée |
| C. Changer seulement les textes | Très court | La recherche resterait invisible | Écartée |

## La nouvelle page, dans l'ordre

1. **Haut.** Titre, photo animée et boutons gardés. Phrase : « Crée ton CV. douzCv trouve les offres qui te
   correspondent et t'aide à postuler. » Barre du bas : 14 sites d'emploi (lus pour toi), offres triées
   (selon ton CV), CV & lettre (adaptés à l'offre), suivi (jusqu'à l'entretien). « Défiler pour découvrir »
   mène à la partie 2.
2. **Ton CV cherche pour toi** (nouveau, `#offres`). Un CV punaisé relié par un fil jaune à trois offres
   marquées « Pour toi » ; une quatrième, éloignée du métier, reste en retrait. Note : « Offres d'exemple.
   Une fois ton CV enregistré, tu vois les vraies offres du Cameroun, du Gabon, du Congo, du Tchad et de
   Côte d'Ivoire. » Bouton « Voir les offres pour moi » vers `/candidatures` : sans compte, l'application
   demande de se connecter, puis revient à cette page.
3. **Vidéo.** Inchangée, sauf « Découvrez » qui devient « Découvre ».
4. **Tableau de mission.** Mêmes pièces punaisées, nouveau fil : ton CV, les offres, ta candidature,
   l'entretien. Le panneau et les boutons d'étape suivent (`mission.js`).
5. **Ton CV face à l'offre** (nouveau, `#compatibilite`). À gauche : 87/100, deux atouts, un point à montrer,
   et la note « Exemple de résultat ». À droite : ton CV s'adapte, ta lettre s'écrit, ta candidature part
   (depuis Gmail quand l'annonce donne une adresse).
6. **Modèles.** Les quatre modèles et le bouton « Voir les 12 modèles », avec dessous les trois points de
   lecture par les robots recruteurs (rubriques, structure, PDF). Sur téléphone, deux modèles par ligne.
7. **Fin.** « Trouve ton poste. », boutons « Créer mon CV » et « Voir les offres pour moi ».

Retirés : la scène de rue sur la lettre (remplacée par la partie 5), et le bloc « 98 % lisible par les ATS » :
à côté du 87/100, deux notes de nature différente se confondraient.

## Contraintes

- Page statique : `douzcv-react/public/page_accueil/` (`index.html`, `mission.css`, `mission.js`).
  `script.js` et `style.css` ne changent pas ; le moteur de défilement ignore déjà une scène absente.
- Une seule image ajoutée : le CV d'une personne inventée (Awa Ngono), environ 30 Ko, chargée au défilement.
- Offres, entreprises et résultat inventés : Wouri Finance, Akanda Médias, Lagune Studio, Sahel Bâtiment.
- Textes lisibles (contraste AA), navigation au clavier, réglage « animations réduites » respecté.
- Titre et description de la page (résultats Google) mis à jour avec la recherche d'emploi.

## Décisions prises par Claude (à corriger si besoin)

- « Créer mon CV » reste le bouton principal : sans CV, la recherche est fermée.
- Les nouvelles parties sont dessinées en HTML, pas en captures d'écran : plus légères et lisibles sur téléphone.
- Le chiffre « 14 sites » compte les sites interrogés par l'application ; deux d'entre eux (Emploi.cm et
  JobInfoCamer) ne répondent pas toujours en ligne.

## Vérification

`npm run build` et `npm run lint` dans `douzcv-react`, puis contrôle à 375, 768 et 1280 px : ordre des parties, liens,
étapes cliquables, fil du tableau, animations réduites, aucune erreur dans la console, aucun débordement.
