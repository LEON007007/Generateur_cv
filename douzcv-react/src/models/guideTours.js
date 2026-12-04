/**
 * Scénarios du guide animé (avatar de Léon).
 *
 * Chaque étape : { pose, title, text, target?, cta? }
 *  - pose   : image de /public/guide (voir POSES)
 *  - target : sélecteurs CSS de l'élément à mettre en lumière (le premier visible est retenu)
 *  - cta    : { label, to } bouton qui mène à une page et ferme le guide
 */

// Avatar de la note de bienvenue intégré à l'application (≈ 12 Ko chacun) : il s'affiche même
// sur une connexion très lente, sans attendre un téléchargement.
import salutFermeInline from '../assets/guide/salut-ferme.webp?inline'
import salutInline from '../assets/guide/salut.webp?inline'

// Poses de l'avatar ; « talk » = version bouche ouverte pour l'animation de parole.
export const POSES = {
  neutre: { src: '/guide/neutre.webp', talk: '/guide/neutre-parle.webp' },
  presente: { src: '/guide/presente.webp', talk: '/guide/presente-parle.webp' },
  astuce: { src: '/guide/astuce.webp', talk: '/guide/astuce-parle.webp' },
  pointe: { src: '/guide/pointe.webp', talk: '/guide/pointe-parle.webp' },
  // Salut : l'image d'origine a la bouche ouverte ; salut-ferme.webp est la même avec la bouche fermée.
  salut: { src: salutFermeInline, talk: salutInline },
  bravo: { src: '/guide/bravo.webp' },
  reflechit: { src: '/guide/reflechit.webp' },
  fete: { src: '/guide/fete.webp' }
}

// Lien de navigation, en-tête (ordinateur) ou barre d'onglets (mobile).
const nav = (path) => [`.header-nav a[href="${path}"]`, `.mobile-tabbar a[href="${path}"]`]

const WELCOME = {
  id: 'bienvenue',
  label: 'Visite complète',
  steps: () => [
    {
      pose: 'salut',
      title: 'Bienvenue sur DouzCV !',
      text: 'Salut, moi c’est Léon, fondateur de DouzCV. En quelques étapes, je te montre comment créer un CV qui décroche des entretiens et trouver les offres faites pour toi.'
    },
    {
      pose: 'presente',
      title: '1. Choisis ton modèle',
      text: '12 mises en page pensées pour différents parcours : classique, créatif, tech, international… Tu peux changer de modèle à tout moment sans perdre ce que tu as écrit.',
      target: nav('/modeles')
    },
    {
      pose: 'pointe',
      title: '2. Remplis ton CV',
      text: 'Dans l’éditeur, tu complètes ton profil, tes expériences, ta formation et tes compétences, avec l’aperçu en direct. Tu as déjà un CV ? Importe-le en PDF ou en Word.',
      target: nav('/editeur')
    },
    {
      pose: 'astuce',
      title: 'Astuce : l’IA t’aide à écrire',
      text: 'Sous les champs, « Rédiger avec IA » reformule ton résumé et tes expériences de façon plus professionnelle. Elle n’invente rien : relis toujours ses propositions.'
    },
    {
      pose: 'presente',
      title: '3. Ta lettre de motivation',
      text: 'Indique le poste et colle l’annonce : l’IA rédige le corps de ta lettre à partir de ton CV. Tu ajoutes ta signature, puis tu la télécharges en PDF.',
      target: nav('/lettre-motivation')
    },
    {
      pose: 'pointe',
      title: '4. Exporte tes documents',
      text: 'Dans l’éditeur, le bouton « Exporter » te donne ton CV en PDF, en Word (.docx) ou en texte brut pour les logiciels de recrutement.'
    },
    {
      pose: 'presente',
      title: '5. Mes CV',
      text: 'Enregistre plusieurs versions de ton CV, une par métier visé par exemple. Reprends-les, duplique-les, renomme-les, et choisis celle qui part avec tes candidatures.',
      target: nav('/mes-cv')
    },
    {
      pose: 'pointe',
      title: '6. Mes candidatures',
      text: 'Choisis un CV dans Mes CV pour débloquer cet espace. Les offres de plus de 10 sites (Cameroun, Côte d’Ivoire, Nigeria, Ghana, télétravail) y sont réunies, et l’IA les classe selon ton CV.',
      target: nav('/candidatures')
    },
    {
      pose: 'astuce',
      title: 'Compatibilité et CV adapté',
      text: 'Ouvre une offre et teste ta compatibilité : un score sur 100, tes atouts et ce qui te manque. À partir de 50/100, l’IA crée une copie de ton CV adaptée à l’offre.'
    },
    {
      pose: 'presente',
      title: 'Postule et suis tout',
      text: 'Envoie ta candidature par e-mail depuis ton Gmail, sans quitter DouzCV, puis suis chaque offre : à postuler, envoyée, entretien, offre reçue…'
    },
    {
      pose: 'pointe',
      title: 'Ton profil et tes paramètres',
      text: 'Touche ton profil, en haut à droite, pour ouvrir les Paramètres : ton compte, ton mot de passe, la connexion Gmail et l’assistance si tu as besoin d’aide.',
      target: ['.user-account-badge']
    },
    {
      pose: 'reflechit',
      title: 'Une question ?',
      text: 'Ce bouton « ? » relance le guide de la page où tu te trouves, quand tu veux. Et si tu bloques, l’équipe DouzCV te répond par e-mail ou sur WhatsApp depuis les Paramètres.',
      target: ['.guide-help-button']
    },
    {
      pose: 'fete',
      title: 'À toi de jouer !',
      text: 'Tout est enregistré automatiquement dans ton compte. Commence par choisir ton modèle : je t’accompagne à chaque étape.',
      cta: { label: 'Choisir mon modèle', to: '/modeles' }
    }
  ]
}

// Candidatures : un guide tant que l'espace est verrouillé, un autre une fois débloqué.
const APPLICATIONS_LOCKED = {
  id: 'candidatures-verrou',
  label: 'Guide des candidatures',
  paths: ['/candidatures'],
  when: ({ applicationsLocked }) => applicationsLocked,
  steps: () => [
    {
      pose: 'salut',
      title: 'Tes candidatures',
      text: 'C’est ici que tu trouves des offres d’emploi et que tu postules. Mais d’abord, choisis le CV qui partira avec tes candidatures.'
    },
    {
      pose: 'pointe',
      title: 'Choisis ton CV',
      text: 'Prends un CV de Mes CV bien rempli, puis « Utiliser pour mes candidatures ». L’espace se débloque aussitôt.',
      target: ['.cv-lock-picker']
    },
    {
      pose: 'astuce',
      title: 'Pas encore de CV enregistré ?',
      text: 'Remplis ton CV dans l’éditeur, puis clique « Enregistrer » : il arrive dans Mes CV et tu pourras le choisir ici.',
      cta: { label: 'Aller à l’éditeur', to: '/editeur' }
    }
  ]
}

const APPLICATIONS = {
  id: 'candidatures',
  label: 'Guide des candidatures',
  paths: ['/candidatures'],
  when: ({ applicationsLocked }) => !applicationsLocked,
  steps: () => [
    {
      pose: 'salut',
      title: 'Ton espace candidatures',
      text: 'Je te montre comment trouver les bonnes offres et postuler en quelques clics.'
    },
    {
      pose: 'presente',
      title: 'Les offres du moment',
      text: 'Les offres de plus de 10 sites sont réunies ici. Choisis la période (24 h à 30 jours) et filtre par poste, entreprise ou ville.',
      target: ['.offers-search-panel']
    },
    {
      pose: 'astuce',
      title: 'Classées par l’IA',
      text: 'L’IA lit ton CV et classe les offres selon le sens de ton métier, pas seulement les mots exacts. Le badge « Pour vous » signale les plus proches de ton profil.',
      target: ['.offers-ai-status', '.offers-profile']
    },
    {
      pose: 'pointe',
      title: 'Voir les détails',
      text: 'Ouvre une offre : missions, profil recherché, expérience demandée, date limite et contact du recruteur.',
      target: ['.offers-details-btn']
    },
    {
      pose: 'reflechit',
      title: 'Teste ta compatibilité',
      text: 'Dans les détails, « Tester ma compatibilité » donne un score sur 100, tes atouts et ce qui te manque. À partir de 50/100, « Adapter mon CV » crée une copie adaptée dans Mes CV, sans rien inventer.'
    },
    {
      pose: 'presente',
      title: 'Suis et postule',
      text: '« Suivre » range l’offre dans ton suivi. Quand l’e-mail du recruteur est connu, postule depuis ton Gmail : l’onglet E-mails garde l’historique de tes envois.',
      target: ['.applications-view-switcher']
    },
    {
      pose: 'bravo',
      title: 'C’est parti !',
      text: 'Bonne chasse ! Le bouton « ? » en haut relance ce guide quand tu veux.'
    }
  ]
}

const EDITOR = {
  id: 'editeur',
  label: 'Guide de l’éditeur',
  paths: ['/editeur'],
  steps: () => [
    {
      pose: 'salut',
      title: 'L’éditeur de CV',
      text: 'Ici, tu remplis ton CV et l’aperçu se met à jour en direct. Sur téléphone, passe de « Formulaire » à « Aperçu » avec les onglets.'
    },
    {
      pose: 'pointe',
      title: 'Remplis chaque section',
      text: 'Infos personnelles, résumé, expériences, formation, compétences, langues : ouvre chaque section et complète-la.',
      target: ['.editor-left-panel']
    },
    {
      pose: 'astuce',
      title: 'Rédiger avec IA',
      text: 'Sous les champs de texte, « Rédiger avec IA » propose une version plus percutante de ce que tu as écrit. Garde, modifie ou annule : c’est toi qui décides.'
    },
    {
      pose: 'presente',
      title: 'Importer un CV existant',
      text: 'PDF, Word ou texte : DouzCV lit ton ancien CV et remplit les champs pour toi. Vérifie ensuite chaque section.',
      target: ['.btn-import-cv']
    },
    {
      pose: 'pointe',
      title: 'Enregistre dans Mes CV',
      text: '« Enregistrer » garde cette version dans Mes CV : tu pourras la retrouver, la dupliquer ou l’utiliser pour tes candidatures.',
      target: ['.btn-save-cv']
    },
    {
      pose: 'bravo',
      title: 'Exporte ton CV',
      text: '« Exporter » te donne ton CV en PDF, en Word ou en texte pour les logiciels de recrutement.',
      target: ['.editor-subheader-actions .btn-primary']
    }
  ]
}

const MY_CVS = {
  id: 'mes-cv',
  label: 'Guide de Mes CV',
  paths: ['/mes-cv'],
  steps: () => [
    {
      pose: 'presente',
      title: 'Ta bibliothèque de CV',
      text: 'Chaque CV enregistré est ici, avec son aperçu. Les CV adaptés à une offre y arrivent aussi.'
    },
    {
      pose: 'pointe',
      title: 'Modifier ou utiliser',
      text: '« Modifier » rouvre le CV dans l’éditeur. « Utiliser pour mes candidatures » le choisit pour postuler et débloque l’espace Candidatures.',
      target: ['.mycv-actions']
    },
    {
      pose: 'astuce',
      title: 'Une version par métier',
      text: 'Duplique un CV pour en faire une version par métier visé, renomme-le pour t’y retrouver, ou supprime ceux dont tu n’as plus besoin.',
      target: ['.mycv-actions-secondary']
    }
  ]
}

const COVER_LETTER = {
  id: 'lettre',
  label: 'Guide de la lettre',
  paths: ['/lettre-motivation'],
  steps: () => [
    {
      pose: 'presente',
      title: 'Ta lettre de motivation',
      text: 'Elle reprend automatiquement tes coordonnées depuis ton CV. Il te reste à la cibler sur l’offre.'
    },
    {
      pose: 'pointe',
      title: 'Destinataire et poste',
      text: 'Indique l’entreprise, le recruteur et le poste visé, puis choisis le style de ta lettre.',
      target: ['section[aria-labelledby="cover-letter-recipient-title"]']
    },
    {
      pose: 'astuce',
      title: 'Laisse l’IA rédiger',
      text: 'Colle l’annonce ou les missions clés, puis « Générer le corps (IA) ». Relis et personnalise le texte avant de l’envoyer.',
      target: ['section[aria-labelledby="cover-letter-offer-title"]']
    },
    {
      pose: 'bravo',
      title: 'Signe et télécharge',
      text: 'Dessine ta signature, puis « Télécharger PDF ». Ta lettre est prête.'
    }
  ]
}

const TEMPLATES = {
  id: 'modeles',
  label: 'Guide des modèles',
  paths: ['/', '/modeles', '/templates'],
  steps: () => [
    {
      pose: 'presente',
      title: 'Choisis ton modèle',
      text: '12 modèles pour tous les parcours. Filtre par catégorie pour trouver celui qui te ressemble.',
      target: ['.templates-filter-desktop', '.templates-catalog']
    },
    {
      pose: 'pointe',
      title: 'Utiliser ce modèle',
      text: 'Clique « Utiliser ce modèle » : tu arrives dans l’éditeur. Tu pourras changer de modèle plus tard sans perdre ton contenu.',
      target: ['.templates-grid']
    }
  ]
}

const SETTINGS = {
  id: 'parametres',
  label: 'Guide des paramètres',
  paths: ['/parametres'],
  steps: () => [
    {
      pose: 'salut',
      title: 'Tes paramètres',
      text: 'C’est ici que tu gères ton compte DouzCV. Je te fais faire le tour en quelques secondes.'
    },
    {
      pose: 'pointe',
      title: 'Ton compte',
      text: 'Ton nom et ton adresse e-mail. Le bouton « Se déconnecter » ferme ta session sur cet appareil : tout reste enregistré dans ton compte.',
      target: ['.settings-account']
    },
    {
      pose: 'presente',
      title: 'Besoin d’aide ?',
      text: 'L’assistance DouzCV te répond par e-mail ou sur WhatsApp. Touche l’un des deux pour nous écrire directement.',
      target: ['.settings-support']
    },
    {
      pose: 'astuce',
      title: 'Ton mot de passe',
      text: 'Change ton mot de passe ici. Tu te connectes avec Google ? Tu peux aussi en définir un pour te connecter avec ton e-mail.',
      target: ['.settings-password']
    },
    {
      pose: 'pointe',
      title: 'Envoie depuis ton Gmail',
      text: 'Connecte ton Gmail pour envoyer tes candidatures depuis ta propre adresse : elles apparaissent dans tes « Envoyés ».',
      target: ['.settings-gmail']
    },
    {
      pose: 'reflechit',
      title: 'Zone sensible',
      text: 'Ce bouton efface tous tes CV, lettres et candidatures, sans retour possible. Ton compte reste actif. Utilise-le seulement si tu veux tout recommencer.',
      target: ['.settings-danger']
    },
    {
      pose: 'bravo',
      title: 'Tu sais tout !',
      text: 'Le bouton « ? » en haut relance ce guide quand tu veux.'
    }
  ]
}

export const TOURS = [WELCOME, APPLICATIONS_LOCKED, APPLICATIONS, EDITOR, MY_CVS, COVER_LETTER, TEMPLATES, SETTINGS]
export const WELCOME_TOUR_ID = WELCOME.id

export const getTour = (id) => TOURS.find((tour) => tour.id === id) || null

/** Guide propre à la page (null si la page n'en a pas). ctx : { applicationsLocked }. */
export const tourForPath = (pathname, ctx = {}) => TOURS.find((tour) => (
  tour.paths?.includes(pathname) && (!tour.when || tour.when(ctx))
)) || null
