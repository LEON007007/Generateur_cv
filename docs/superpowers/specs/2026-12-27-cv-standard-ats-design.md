# CV au standard ATS sur les 12 modèles — conception

## Pourquoi

Des utilisateurs disent que les CV « font IA » et que certains ne passent pas les filtres ATS (logiciels qui
lisent les CV avant le recruteur). Demande : revoir le design et mettre **tous** les modèles au standard ATS.

## Ce que montrent les tests (12 PDF fabriqués par l'application, CV inventé, lus avec `pdftotext`)

| Problème | Modèles touchés |
|---|---|
| Le PDF est une photo ; tout le texte est invisible, posé par-dessus. Un contrôle anti-triche peut y voir du texte caché | 12 sur 12 |
| La première ligne lue n'est pas le nom (titre du poste, initiales « AN », ou « Profil international & mobilité », que la personne n'a pas écrit) | 12 sur 12 |
| Rubriques côte à côte, donc mélangées par un lecteur qui va de gauche à droite | 11 sur 12 |
| Dates coupées en deux et séparées du poste | L'Européen |

Côté design, ce qui donne l'effet « IA » : pastilles, petites icônes, encadrés teintés, frises à points, rond
d'initiales, et la même police partout.

## Objectifs

- Un PDF en **vrai texte visible**, avec la police du CV intégrée. Plus aucun texte invisible.
- Une seule colonne, lue dans le même ordre par une personne et par un logiciel : métier, nom, coordonnées sur une
  ligne, puis des rubriques aux titres actuels (Profil professionnel, Expériences professionnelles, Formation,
  Compétences, Langues).
- 12 modèles qui se distinguent par la typographie : police, alignement, titres, traits, densité, ordre des rubriques.
- Même structure dans l'aperçu, le PDF, le Word et les pièces jointes des e-mails.

## Décisions de l'utilisateur (2026-12-27)

- **La profession en premier, puis le nom.** Le nom reste facile à repérer pour un logiciel : il est le titre principal
  du document Word et l'auteur du fichier PDF.
- **Des aperçus avec une photo de profil**, pour voir le CV final d'un coup d'œil, sur la page Modèles et l'accueil.
  Personne et parcours inventés ; le visage est celui du candidat déjà présent dans l'animation de l'accueil.

## Hors périmètre

- Le design de la lettre de motivation (son PDF passe aussi en vrai texte, car la fabrication est commune).
- Les données des CV enregistrés, la base, le serveur.

## À ne pas faire

- Promettre « 100 % ATS » ou un taux de réussite : chaque logiciel a ses propres règles.
- Ajouter dans un CV un texte que la personne n'a pas écrit.
- Supprimer la photo d'une personne qui en a mis une.

## Approches étudiées

| Approche | Avantages | Inconvénients | Choix |
|---|---|---|---|
| A. Les 12 modèles en une colonne, un seul composant et 12 styles | Répond à « tous les modèles » ; lecture sûre ; un seul endroit à entretenir | Le Créatif perd sa colonne colorée, L'Européen ses deux colonnes | **Proposée** |
| B. 8 modèles ATS et 4 modèles « design » signalés | Garde des modèles très visuels | Une partie des CV resterait risquée | Écartée |
| C. Corriger seulement le PDF | Court | Colonnes toujours mélangées, design inchangé | Écartée |

## Réalisation

- `templates/CvSheet.jsx` et `models/cvStyles.js` remplacent les 12 composants. Les identifiants des modèles ne changent
  pas : chaque CV enregistré garde son modèle et prend le nouveau style.
- Chaque modèle a sa police ; Poppins reste celle de L'ATS Bleu (modèle Word de départ). Une autre police choisie par
  la personne reste prioritaire. La couleur choisie sert au nom, aux titres et aux traits.
- PDF : les traits, bandes et photos restent dessinés ; le texte est écrit par jsPDF (déjà installé) à la même place que
  dans l'aperçu. Polices en `.ttf` lues chez Google Fonts, au moment du téléchargement seulement ; si elles sont
  injoignables, une police standard du PDF les remplace.
- Word : mêmes styles, sans tableau de mise en page.
- Vignettes, descriptions et badges des modèles, textes du guide et page d'accueil mis à jour.

## Vérification

- Les 12 PDF relus par `pdftotext`, en ordre du fichier et de gauche à droite : métier puis nom en tête, cinq rubriques
  dans l'ordre, dates à côté du poste, accents exacts, aucun texte invisible.
- CV court, CV de deux pages, CV avec photo, champs vides, noms longs, caractères spéciaux.
- Aperçu et PDF comparés à l'œil ; Word relu ; pièces jointes d'e-mail ; téléphone.
