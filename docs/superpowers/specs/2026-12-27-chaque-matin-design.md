# « Chaque matin » : offres, candidatures automatiques et rapport à 7 h — conception

## Pourquoi

Demande de l'utilisateur : chaque jour à 7 h, pour les personnes qui l'acceptent, chercher les offres selon leur ville
et leur CV, envoyer les candidatures par e-mail **aux recruteurs aussi**, et leur rendre compte par un rapport quotidien,
même quand rien n'a été trouvé. La fonction doit être facile à trouver et à comprendre.

## Objectifs

- La personne active une fois ; ensuite, elle n'a rien à faire et sait chaque matin ce qui a été fait en son nom.
- Un rapport par jour, toujours : offres trouvées, candidatures envoyées, ou « rien de nouveau aujourd'hui ».
- Une candidature automatique ne part que vers une offre récente, très proche du CV, avec une adresse sûre.
- Arrêt immédiat, à tout moment.
- Aucun outil payant, aucun CV confié à un nouveau service.

## Hors périmètre

- Remplir les formulaires des sites d'emploi, WhatsApp, relances automatiques, choix de l'heure par la personne.
- Lire les réponses des recruteurs : douzCv n'a que le droit d'envoyer, pas de lire Gmail.

## À ne pas faire

- Envoyer deux fois à la même offre, ou réessayer un envoi dont on ignore s'il est parti.
- Envoyer un texte écrit par l'IA que la personne n'a jamais vu.
- Joindre une lettre de motivation rédigée pour une autre entreprise.
- Activer l'envoi automatique par défaut, ou laisser l'ancienne promesse de confidentialité en ligne.
- Promettre un nombre de candidatures ou un emploi.

## Constats (27/12/2026)

- Offres publiées sur 7 jours dans la base : 209, dont 64 avec une adresse e-mail (31 %), tous métiers et pays confondus.
  Pour une personne donnée, beaucoup de jours seront sans candidature : le rapport est donc essentiel.
- Les annonces ont une date, pas une heure. « Dernières 24 h » veut dire : publiée hier ou aujourd'hui, et jamais encore
  signalée à cette personne.
- Le PDF d'un CV est fabriqué dans le navigateur ; le serveur ne sait pas le faire.
- L'envoi passe par le Gmail de la personne (Clerk donne l'accès, renouvelé à la demande).
- `legal/confidentialite.html` affirme : « Aucun e-mail n'est envoyé sans une action explicite de votre part (bouton "Envoyer") ».
- Projet Google en mode « test » : 100 personnes au plus, et accès perdu 7 jours après l'accord. État actuel non vérifié.

## Approches étudiées

| Approche | Avantages | Inconvénients | Choix |
|---|---|---|---|
| A. Minuteur Supabase, travail sur Vercel | Gratuit, à l'heure, reprises possibles, rien de nouveau à installer | Deux extensions Supabase à activer | **Proposée** |
| B. Minuteur Vercel | Très court | Gratuit : une fois par jour, entre 7 h 00 et 7 h 59, sans reprise | Écartée |
| C. GitHub Actions | Gratuit | Départ souvent en retard, clés à recopier | Écartée |
| D. Make, Zapier, n8n | Visuel | CV confiés à un tiers, forfaits limités ou serveur à payer | Écartée |

Destinataires : la personne **et** les recruteurs (choix de l'utilisateur, 27/12/2026).

## Ce que voit la personne

Nouvel onglet dans **Mes candidatures** : Offres · Suivi · E-mails · **Chaque matin**.

```
Tes offres, chaque matin à 7 h
  CV : Communication      Ville : Douala  [x] et le télétravail

  (o) Me les envoyer seulement
  ( ) Postuler aussi à ma place   3 candidatures par jour au plus
      [ Voir l'e-mail qui partira ]
      [ ] J'autorise douzCv à envoyer mon CV en mon nom, sans me redemander

  [ Activer ]
------------------------------------------------------------------
En marche · prochain passage demain à 7 h            [ Arrêter ]
  27 déc.  5 offres, 2 candidatures envoyées          Voir
  26 déc.  Rien de nouveau (14 sites lus)             Voir
```

- « Postuler aussi » demande la case d'accord et un Gmail connecté. La date et la version de l'accord sont gardées.
- « Voir l'e-mail » montre l'objet, le texte exact et la pièce jointe. La personne peut modifier le texte modèle.
- Trois autres portes d'entrée : une carte en haut de l'onglet Offres, une proposition après l'enregistrement d'un CV,
  et une partie sur la page d'accueil (« Pendant que tu dors, ton CV cherche »).

Le rapport arrive par e-mail (du Gmail de la personne vers elle-même) et dans la cloche de l'application :

```
Objet : Ce matin : 5 offres, 2 candidatures envoyées
Candidatures envoyées      Responsable communication, Wouri Finance (92/100)
À toi de jouer             Community manager, Akanda Médias : postuler sur le site
Sites qui n'ont pas répondu : Emploi.cm
[ Ouvrir douzCv ]   [ Arrêter ou régler ]
```

Rien trouvé : « Rien de nouveau pour toi aujourd'hui. 14 sites lus. On recommence demain à 7 h. »
Si Gmail n'est plus connecté : le rapport reste dans la cloche, avec le bouton pour reconnecter, et aucune candidature ne part.

## Règles d'une candidature automatique (toutes obligatoires)

1. Offre publiée hier ou aujourd'hui, non expirée, dans la ville choisie (ou en télétravail si coché).
2. Note de l'IA d'au moins 75/100. IA indisponible : rapport seulement, avec le tri par mots-clés, aucune candidature.
3. Adresse écrite dans le texte de l'annonce, qui n'appartient pas au site d'emploi.
4. Pas d'adresse Gmail, Yahoo ou autre messagerie gratuite (risque d'arnaque) : la candidature est préparée mais attend l'accord de la personne (voir « À valider »).
5. Offre jamais candidatée, et recruteur jamais contacté par cette personne depuis 30 jours.
6. Trois par jour au plus, les mieux notées d'abord.

Contenu : le texte modèle vu par la personne, complété par le poste, l'entreprise et le site ; le CV en PDF. Pas de lettre jointe.
Chaque envoi apparaît dans Suivi (statut « envoyée ») et dans E-mails, avec la mention « automatique ».

Pause automatique des candidatures (le rapport continue et l'explique) : 48 h sans ouvrir douzCv, ou deux refus de Gmail de suite.

## Fonctionnement

1. **7 h 00, heure du Cameroun (6 h 00 UTC), puis toutes les 5 minutes jusqu'à 7 h 55 :** le minuteur s'arrête aussitôt si tout le monde est servi.
2. Chaque passage lit les 14 sites une seule fois pour tout le monde, puis traite les personnes pas encore servies, dans la limite de
   temps de Vercel (300 s). Les passages suivants servent de reprise.
3. Pour chaque personne : réserver sa journée, choisir les offres, noter par l'IA (un seul appel), envoyer, écrire le rapport.

- **Pas de doublon :** une ligne unique par personne et par jour, et une par personne et par offre, écrites **avant** l'envoi. Un envoi au
  résultat inconnu est marqué « à vérifier » dans le rapport et n'est jamais relancé.
- **Accès à la route de 7 h :** le minuteur crée un jeton à usage unique dans la base ; le serveur le vérifie puis le consomme. Aucune
  nouvelle clé à copier dans Vercel.
- **PDF :** fabriqué à l'activation puis à chaque enregistrement de ce CV, gardé dans un espace privé. PDF plus ancien que le CV :
  pas de candidature, et le rapport demande d'ouvrir le CV.
- **Heure :** 7 h au Cameroun, Gabon, Congo et Tchad ; 6 h en Côte d'Ivoire. L'écran le précise.

## Base de données (à créer après accord)

- Extensions `pg_cron` et `pg_net` (disponibles, non installées).
- `auto_settings` : une ligne par personne (CV, ville, télétravail, mode, texte modèle, accord, dernière visite, pause).
- `auto_reports` : une ligne par personne et par jour ; effacée après 60 jours.
- `auto_sends` : une ligne par personne et par offre.
- `auto_runs` : jetons du minuteur, lisibles par le serveur seulement.
- Espace de fichiers privé `auto-cv`.
- Chacun lit et efface seulement ses lignes, et règle ses propres choix ; seul le serveur écrit les rapports et les envois. « Effacer toutes mes données » couvre aussi ces éléments.

## Mise en route, en deux étapes

1. **Rapport du matin** à la personne, sans candidature. Essayé d'abord sur le seul compte du propriétaire pendant quelques jours.
2. **Candidatures automatiques**, d'abord en essai : les e-mails arrivent au propriétaire et non aux recruteurs. Ouverture ensuite.

Avant l'étape 2 : mise à jour de la page de confidentialité et des conditions, et projet Google « en production »
(action du propriétaire ; Google peut demander une validation).

## Vérification

- Tests automatiques des six règles, du jour vide, du double passage, de la panne en plein envoi, de Gmail déconnecté, de l'IA absente.
- Essai réel sur le compte du propriétaire ; aucun recruteur contacté pendant les essais.
- Écran contrôlé sur ordinateur et téléphone.

## Changements demandés par l'utilisateur pour l'étape 2 (27/12/2026)

- **Message écrit par l'IA** pour chaque entreprise, sans relecture avant l'envoi (remplace le texte modèle). Il est contrôlé : aucun chiffre absent
  du CV et de l'annonce, entreprise nommée, ni lien ni adresse ; sinon un message simple le remplace. Chaque texte envoyé reste visible.
- **Un e-mail par heure au plus**, de 8 h 10 à 18 h 10 au Cameroun, et de 1 à 8 par jour selon le choix de la personne (5 par défaut).
- **Offre déjà candidatée signalée** dans la recherche manuelle : « Déjà postulé », « Déjà postulé par douzCv » ou « Candidature prévue ».
- Trois modes : rapport seul, **essai** (les e-mails arrivent à la personne) et réel (aux recruteurs, avec accord coché).

## Décisions prises par Claude (à corriger si besoin)

Note minimale de 75, annonces qui demandent de l'argent écartées, 30 jours entre deux messages au même recruteur, messageries gratuites exclues,
pause après 48 h sans visite (14 jours jusqu’au 28 décembre 2026), pas de lettre jointe, nom « Chaque matin ».

## Laissé au constructeur

Découpage des fichiers, partage du calcul de note entre navigateur et serveur, forme HTML du rapport, taille des lots.

## À valider (28 décembre 2026)

Beaucoup de vraies petites entreprises recrutent avec une adresse Gmail ou Yahoo. Au lieu d'écarter ces offres, douzCv prépare tout et demande.

- À 7 h : 3 au plus par matin, mêmes règles que l'envoi automatique (note de 75, pas d'arnaque, pas de doublon). Le message est écrit tout de suite, statut `review`.
- L'annonce passe par le rapport, la cloche et l'onglet « Envoi automatique ». Le bouton de l'e-mail ouvre douzCv, il n'envoie rien : certaines messageries ouvrent les liens toutes seules.
- « Envoyer » : `POST /api/matin { action: 'validate' }`. La ligne est réservée en une requête (compte, statut, mode, moins de 48 h), donc jamais deux envois. Si Gmail refuse, la carte revient avec le texte de la personne ; sans réponse de Gmail, rien n'est relancé.
- « Ignorer » retire la ligne. Sans réponse après 48 h, la carte disparaît et le serveur la refuse.
- Le minuteur (`envoi_claim`) ne prend que `queued` : une candidature à valider ne peut pas partir seule.
- Ordre de mise en ligne : la migration `20261228210000` d'abord, le code ensuite. Sinon le rapport de 7 h échoue pour les personnes qui ont une offre à valider.

## Notifications sur le téléphone (28 décembre 2026)

But : relancer les personnes, douzCv fermé. Web Push standard, chiffré par `server/models/push.model.js` (Node seul, aucune dépendance ni compte à créer).

- **Accord** : une carte dans l'application (4 s après l'ouverture si elle est installée, 20 s dans un navigateur). La question du téléphone ne part qu'après un appui. « Plus tard » : elle revient 3 minutes après, puis à chaque visite, jusqu'à l'accord (demande de l'utilisateur, même rythme que la carte d'installation). Refus : le navigateur interdit de reposer la question, la carte rappelle une fois par visite comment changer d'avis. Sur un appareil partagé, chaque compte donne son accord ; la déconnexion le retire.
- **iPhone** : seulement si douzCv est ajouté à l'écran d'accueil, iOS 16.4 au moins.
- **Ce qui part** : une notification au plus par matin (candidature à valider, sinon arrêt proche des envois, sinon pause, sinon nouvelles offres), les messages de l'équipe, les messages de Recrutement. Rien si rien à dire.
- **Admin** : nombre d'accords, filtre « Notifications acceptées », appareils par personne, et combien de personnes un message a atteintes.
- **Sécurité** : l'adresse d'un appareil permet de lui écrire. Le navigateur ne lit que `endpoint` et `user_id` de ses propres lignes ; les clés restent au serveur ; seuls les services de Google, Mozilla, Apple et Microsoft sont appelés. Un appareil qui répond 404 ou 410 est effacé.
- **La clé du serveur est créée une fois**, dans `push_keys`. L'effacer oblige tout le monde à accepter de nouveau.
- Ordre de mise en ligne : la migration `20261228220000` d'abord, le code ensuite. Sinon la vue d'ensemble, les fiches et les messages de l'admin échouent.
