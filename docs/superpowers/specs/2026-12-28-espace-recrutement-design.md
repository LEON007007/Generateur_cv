# Espace recrutement : conception

Maquettes validées par l'utilisateur (images locales : `.playwright-mcp/maquettes-recrutement/`).
Tables : `supabase/migrations/20261228100000_espace_recrutement.sql`, accord donné le 28/12/2026.

## Pourquoi

Permettre à tout membre de douzCv de trouver quelqu'un pour un poste ou un service, et aux candidats d'être trouvés,
dans une interface à part et avec une messagerie protégée.

## Choix de l'utilisateur

- Tout le monde peut recruter : un système de collaboration, sans validation d'entreprise.
- L'e-mail et le téléphone sont visibles, s'ils sont dans le CV.
- Celui qui cherche un service écrit en premier.
- Un seul compte sert aux deux espaces ; l'espace est gratuit ; la messagerie est en texte seulement.
- Le design est celui de l'application ; le bouton « Recruter » est en haut de toutes les pages, avant « ? » et la cloche.

## Ce que voit la personne

1. **Mes CV** : « Privés » et « Recrutement ». « Envoyer vers Recrutement » montre d'abord ce qui sera visible, puis
   crée une copie. « Retirer » la supprime. Supprimer le CV privé retire aussi la copie.
   Modifier le CV privé ne change pas la copie : un bouton « Mettre à jour » apparaît.
2. **Recruter** ouvre `/recrutement` : Profils, Messages, Mon profil, avec un retour à douzCv.
3. **Profils** : rien n'est cherché avant « Valider la recherche ». 10 profils à la fois, puis la suite en défilant.
4. **Discussion** : texte, bloquer, signaler. Sur la maquette, « Visible par vous deux seulement » devient
   « Les autres membres ne peuvent pas la lire », car un signalement transmet une copie à l'équipe.
5. **Cloche** : qui écrit, pour quel service, début du message ; elle vibre tant qu'il reste un message non lu.

## Classement

Le métier est obligatoire et compte pour 50 points, la ville 20, les compétences 15, l'expérience 10, les langues 5.
Un critère non rempli ne compte pas. L'IA ne sert qu'à proposer des noms de métiers proches du mot cherché : aucun CV ni
nom de candidat ne lui est envoyé. Si elle est indisponible, la recherche marche avec le mot seul.

## Approches étudiées

| Approche | Pour | Contre | Choix |
|---|---|---|---|
| A. Règles et fonctions dans Supabase | Rien de nouveau à payer ; l'accès est vérifié par la base | Fonctions SQL à tester | **Retenue** |
| B. Tout passer par le serveur Vercel | Code JavaScript seulement | Chaque message consomme le forfait ; une erreur du serveur ouvrirait tout | Écartée |
| C. Service de messagerie externe | Prêt à l'emploi | Payant ensuite, messages confiés à un tiers | Écartée |

Nouveaux messages : vérification toutes les 20 secondes quand la page est ouverte et visible. Le direct de Supabase
pourra la remplacer si l'usage grandit.

## Sécurité

- Aucun accès sans compte. Les CV privés, la lettre, la signature et le dossier photo restent inaccessibles aux autres.
- Une discussion n'est lisible que par ses deux participants ; personne ne peut écrire au nom d'un autre.
- 15 nouvelles personnes par jour et 15 messages par minute au plus. Bloquer vaut dans les deux sens.
- Un signalement copie les 50 derniers messages pour l'Administration et bloque la discussion.
- Les messages ne sont pas chiffrés de bout en bout : l'équipe qui détient la clé secrète pourrait techniquement y accéder.
- Avant la mise en ligne : politique de confidentialité et conditions à jour, « Effacer toutes mes données » étendu.

Risque accepté : tout inscrit peut noter l'e-mail et le téléphone des CV partagés. La recherche limite le volume, sans l'empêcher.

## Hors périmètre

Fichiers et appels dans la discussion, alertes quand l'application est fermée, avis et notes, paiement, vérification d'identité.

## Ordre de construction

1. Mes CV en deux parties : partager, mettre à jour, retirer.
2. Interface Recrutement : bouton, recherche, fil de profils, Mon profil.
3. Messagerie et cloche.
4. Signalements dans l'Administration, pages légales, guide, essais avec deux comptes.
