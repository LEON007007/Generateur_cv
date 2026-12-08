# CV adapté ouvert directement + lettre de motivation depuis l'offre — conception

## Intention

Après le test de compatibilité d'une offre (page Candidatures, fenêtre « Détails de l'offre »), le candidat doit
obtenir sans détour un CV et une lettre faits pour cette offre :

- « Adapter mon CV » ouvre directement le CV adapté dans l'éditeur, même si l'éditeur contient déjà un CV ;
- un bouton « Créer la lettre de motivation » remplit la lettre avec les informations de l'offre (poste,
  entreprise, référence, destinataire et sa fonction s'ils figurent dans l'annonce) et la rédige tout de suite.

## Objectifs / non-objectifs / anti-objectifs

- Objectifs : zéro passage obligé par Mes CV ; lettre prête à relire en un clic ; aucune perte de travail.
- Non-objectifs : refaire l'éditeur de lettre ; changer le calcul du score ; nouveau stockage.
- Anti-objectifs : écraser sans sauvegarde un CV en cours ; inventer un destinataire absent de l'annonce ;
  inventer des faits dans la lettre ; consommer deux appels d'IA pour une lettre.

## Approches considérées (choix de l'utilisateur)

CV, quand l'éditeur contient déjà un CV :
- **A — retenue** : la copie adaptée (comme aujourd'hui, dans Mes CV) s'ouvre toujours dans l'éditeur ; le CV en
  cours est d'abord enregistré dans Mes CV. L'original reste intact pour les autres offres.
- B : modifier l'original — écarté (la version générale serait perdue).

Lettre, lecture de l'offre :
- **1 — retenue** : un seul appel d'IA, réponse JSON avec destinataire, référence et corps de la lettre.
- 2 : deux appels (extraction puis générateur actuel) — écarté, double quota.
- 3 : règles de recherche sans IA — écarté, imprécis.

## Comportement

### Remplacer le contenu de l'éditeur (partagé par les deux boutons)

- L'éditeur contient déjà ce CV (`editingSavedCvId` = l'identifiant visé) : on le garde tel quel.
- L'éditeur est vide : on charge le CV visé.
- L'éditeur contient autre chose : on l'enregistre dans Mes CV (mise à jour du CV repris, ou nouveau CV), puis on
  charge le CV visé. Si l'enregistrement est impossible (ex. nom manquant), une fenêtre propose « Remplacer quand
  même » ou « Annuler » ; rien n'est remplacé sans ce choix.
- La logique existe déjà dans `MyCvs.jsx` (`openInEditor` avec `saveDraftFirst`) : elle est déplacée dans le
  contrôleur pour être partagée, pas recopiée.

### « Adapter mon CV à cette offre »

Inchangé jusqu'à la création de la copie adaptée ; ensuite, toujours : remplacement de l'éditeur (règle ci-dessus)
puis ouverture de `/editeur`. Le message « est prêt dans Mes CV » et la liste des changements disparaissent du
cas « éditeur occupé ».

### « Créer la lettre de motivation »

- Visible dès que le test de compatibilité a donné un résultat, quel que soit le score.
- CV utilisé : la copie adaptée si elle vient d'être créée dans cette fenêtre, sinon le CV testé. Il est mis dans
  l'éditeur avec la règle de remplacement.
- Un appel d'IA (JSON) reçoit le profil du CV et l'offre (titre, entreprise, ville, description) et renvoie :
  `recipientName` (nom et fonction, ex. « Monsieur Paul Ndi, Directeur Général », vide si absent de l'annonce),
  `recipientAddress` (vide si absente), `jobReference` (vide si absente), `body` (corps de la lettre, mêmes règles
  que le générateur actuel : aucun fait inventé, pas d'en-tête ni de formule de politesse).
- La lettre de l'éditeur reçoit : `jobTitle`, `companyName`, `jobDescription` (extrait de l'offre), `jobReference`,
  `recipientName`, `recipientAddress`, `subject` (« Candidature au poste de … »), `body`. Signature, lieu, date,
  modèle de lettre : inchangés.
- Puis ouverture de `/lettre-motivation`. Le candidat relit et enregistre.
- Erreur d'IA (quota, réponse illisible) : message dans la fenêtre, aucune donnée de la lettre modifiée.

## Contraintes

- Aucun nom de destinataire inventé : champ vide si l'annonce n'en donne pas.
- Le texte envoyé à l'IA est celui déjà envoyé aujourd'hui (profil du CV + offre) ; pas de nouvelle donnée.
- Tests `node --test` sur la partie pure : construction de la consigne et lecture de la réponse JSON.
- Vérification dans l'app avec Playwright (l'utilisateur se connecte lui-même).

## Laissé au développeur

- Le découpage exact des fonctions et des fichiers ; la longueur de l'extrait de l'offre envoyé à l'IA.
