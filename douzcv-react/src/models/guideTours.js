/**
 * Scénarios du guide animé (avatar de Léon).
 *
 * Chaque étape : { pose, title, text, target?, cta?, path?, next?, push?, install? }
 *  - pose   : image de /public/guide (voir POSES)
 *  - target : sélecteurs CSS de l'élément à mettre en lumière (le premier visible est retenu)
 *  - cta    : { label, to } bouton qui mène à une page et ferme le guide
 *  - path   : page où l'étape se passe ; sans elle, l'étape se passe sur la page où le guide a commencé
 *  - next   : texte du bouton « Suivant » ; l'élément mis en lumière se touche aussi
 *  - push   : activation des notifications ; le guide n'avance pas et ne s'arrête pas tant qu'elle n'est pas faite (voir Guide.jsx)
 *  - install : installation de l'application ; toujours facultative (« Plus tard »)
 * steps({ bell, install }) : `install` = `state` de public/pwa-install.js ; `bell` = 'todo' si cet appareil ne reçoit pas encore les notifications, 'on' s'il les reçoit, '' s'il ne les connaît pas.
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

// La cloche d'abord : on emmène la personne l'activer dans les Paramètres, puis la visite reprend. Déjà active : on le dit, sans quitter la page.
const bellFirst = (bell) => bell === 'todo' ? [
  {
    pose: 'pointe',
    title: 'D’abord, ta cloche',
    text: 'Avant de commencer, active ta cloche de notification : tu ne rateras aucune offre d’emploi ni aucune réponse. Ça se passe dans tes paramètres. Viens, je t’y emmène.',
    target: ['.user-account-badge'],
    next: 'Paramètres'
  },
  {
    pose: 'astuce',
    title: 'Active ta cloche',
    text: 'Touche « Activer », puis « Autoriser » quand ton appareil te le demande. C’est obligatoire pour continuer : juste après, on reprend la visite là où on était.',
    path: '/parametres',
    target: ['.settings-notifications'],
    push: true
  }
] : bell === 'on' ? [
  {
    pose: 'bravo',
    title: 'Ta cloche est active',
    text: 'C’est bien : cet appareil te prévient dès qu’une offre d’emploi ou une réponse arrive. Tu retrouves tout ici.',
    target: ['.notif-bell']
  }
] : []

// L'application ensuite, au même endroit, tant qu'elle n'est pas installée. On peut passer.
const installNext = (install) => install === 'ready' ? [
  {
    pose: 'presente',
    title: 'Installe douzCv',
    text: 'Touche « Installer » : douzCv se pose à côté de tes autres applications. C’est gratuit et léger. Pas maintenant ? Touche « Plus tard ».',
    path: '/parametres',
    target: ['.settings-install'],
    install: true
  }
] : install === 'gesture' ? [
  {
    pose: 'presente',
    title: 'Installe douzCv',
    text: 'Suis ces étapes : douzCv se pose à côté de tes autres applications, et sa cloche peut te prévenir. Ce n’est pas obligatoire, tu peux le faire plus tard.',
    path: '/parametres',
    target: ['.settings-install']
  }
] : []

const WELCOME = {
  id: 'bienvenue',
  label: 'Visite complète',
  steps: ({ bell, install } = {}) => [
    {
      // Texte lu par la voix enregistrée (public/guide/voix) : à garder mot pour mot.
      pose: 'salut',
      title: 'Bienvenue sur DouzCV !',
      text: 'Salut, moi c’est Léon, fondateur de DouzCV. En quelques étapes, je te montre comment créer un CV qui décroche des entretiens et trouver les offres faites pour toi.'
    },
    ...bellFirst(bell),
    ...installNext(install),
    // Une étape par partie de l'application.
    {
      pose: 'presente',
      title: 'Crée ton CV',
      text: 'Choisis un des 12 modèles. Ensuite, écris, ou touche « Raconte-toi » : tu parles, et l’IA écrit ton CV. Tu en as déjà un ? Importe-le en PDF ou en Word.',
      target: nav('/modeles')
    },
    {
      pose: 'neutre',
      title: 'Range tes CV',
      text: 'Tous tes CV sont dans « Mes CV ». Fais-en un par métier et choisis celui qui part avec tes candidatures.',
      target: nav('/mes-cv')
    },
    {
      pose: 'pointe',
      title: 'Trouve des offres et postule',
      text: 'douzCv lit plus de 50 sites d’emploi en Afrique et met en premier les offres proches de ton CV. Si tu l’actives, il recommence chaque matin à 7 h et postule pour toi.',
      target: nav('/candidatures')
    },
    {
      pose: 'astuce',
      title: 'Écris ta lettre',
      text: 'Donne le poste et colle l’annonce : l’IA écrit la lettre à partir de ton CV. Tu relis, tu signes, et elle reste rangée dans « Mes lettres ».',
      target: nav('/lettre-motivation')
    },
    {
      pose: 'presente',
      title: 'Recrute, ou fais-toi trouver',
      text: 'Tu cherches quelqu’un ? Tape un métier et une ville, regarde les CV et écris à la personne. Partage aussi le tien : on pourra te contacter.',
      target: ['.recruit-btn']
    },
    {
      pose: 'pointe',
      title: 'Surveille la cloche',
      text: 'Quand elle sonne, il y a du nouveau : un recruteur t’a écrit, une candidature est partie, tes offres du matin sont là. Touche la ligne, tu arrives au bon endroit.',
      target: ['.notif-bell']
    },
    {
      pose: 'neutre',
      title: 'Règle ton compte',
      text: 'Connecte ton Gmail ici : tes candidatures partiront de ta propre adresse.',
      target: ['.user-account-badge']
    },
    {
      pose: 'fete',
      title: 'À toi de jouer !',
      text: 'Un doute ? Touche « ? » : je t’explique la page où tu te trouves. On commence par le modèle ?',
      target: ['.guide-help-button'],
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
      pose: 'pointe',
      title: 'Choisis d’abord ton CV',
      text: 'C’est lui qui partira avec tes candidatures. Il doit être rempli à 100 %. Il manque quelque chose ? Touche « Compléter ce CV ».',
      target: ['.cv-lock-picker']
    },
    {
      pose: 'astuce',
      title: 'Pas encore de CV ?',
      text: 'Remplis-le dans l’éditeur, puis touche « Enregistrer ». Tu le retrouveras ici.',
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
      pose: 'presente',
      title: 'L’envoi automatique',
      text: 'Connecte ton Gmail et dis ce que tu cherches. À 7 h, douzCv trouve tes offres. Dès 8 h, il écrit à un recruteur par heure, avec ton CV, et te prévient à chaque envoi.',
      target: ['.autopilot-actions', '.morning-card']
    },
    {
      pose: 'astuce',
      title: 'Commence par un essai',
      text: 'Avec « Faire un essai », les messages arrivent chez toi, pas chez les recruteurs. Ensuite, ouvre douzCv au moins tous les deux jours, sinon tout s’arrête.',
      target: ['.autopilot-actions', '.morning-card']
    },
    {
      pose: 'pointe',
      title: 'Tes quatre onglets',
      text: '« Offres » pour chercher, « Envoi auto » pour régler les envois et valider ceux qui attendent ton accord, « Suivi » pour savoir où tu en es, « E-mails » pour relire ce qui est parti.',
      target: ['.applications-view-switcher']
    },
    {
      pose: 'presente',
      title: 'Deux boutons à connaître',
      text: 'Dans « Envoi auto », « Préparer ma candidature » écrit ton message quand le recruteur ne donne pas son e-mail. « Remplir ma journée » propose aussi ton profil à d’autres entreprises.',
      target: ['.applications-view-tab:nth-child(2)']
    },
    {
      pose: 'astuce',
      title: 'Les offres pour ton CV',
      text: 'L’IA les classe selon ton métier. Passe sur « Toutes » pour élargir la recherche.',
      target: ['.offers-result']
    },
    {
      pose: 'reflechit',
      title: 'Avant de postuler',
      text: 'Ouvre les détails : ta compatibilité sur 100, un CV adapté à l’offre et la lettre qui va avec.',
      target: ['.offers-details-btn']
    }
  ]
}

const EDITOR = {
  id: 'editeur',
  label: 'Guide de l’éditeur',
  paths: ['/editeur'],
  steps: () => [
    {
      pose: 'presente',
      title: 'Parle, l’IA écrit',
      text: 'Avec « Raconte-toi », dis ta ville, ton métier, où tu as travaillé. Le texte s’écrit pendant que tu parles, et tu peux le corriger sans couper le micro.',
      target: ['.tell-open']
    },
    {
      pose: 'presente',
      title: 'Tu as déjà un CV ?',
      text: 'Importe-le en PDF, Word ou texte : les champs se remplissent, tu vérifies.',
      target: ['.btn-import-cv']
    },
    {
      pose: 'astuce',
      title: 'Vise les 100 %',
      text: '« Mon CV est-il prêt ? » te montre ce qu’il manque. À 100 %, tu peux postuler.',
      target: ['.cv-checklist']
    },
    {
      pose: 'pointe',
      title: 'Remplis, section par section',
      text: 'L’aperçu suit en direct. Sous les textes, « Rédiger avec IA » propose une version plus percutante : tu gardes ou tu annules.',
      target: ['.editor-left-panel']
    },
    {
      pose: 'astuce',
      title: 'Enregistre',
      text: 'Ton CV rejoint « Mes CV », prêt pour tes candidatures. Le bouton « Mes CV », à côté, rouvre un CV déjà fait.',
      target: ['.btn-save-cv']
    },
    {
      pose: 'bravo',
      title: 'Télécharge',
      text: '« Exporter » te donne ton CV en PDF, en Word ou en texte.',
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
      title: 'Tous tes CV sont ici',
      text: 'Modifie-les, ou touche « Utiliser pour mes candidatures » pour choisir celui qui part aux recruteurs.',
      target: ['.mycv-use', '.mycv-actions']
    },
    {
      pose: 'astuce',
      title: 'Une version par métier',
      text: 'Duplique un CV, renomme-le et adapte-le : tu gardes l’original.',
      target: ['.mycv-actions-secondary']
    },
    {
      pose: 'pointe',
      title: 'Fais-toi trouver',
      text: '« Envoyer vers Recrutement » montre une copie de ton CV aux membres qui recrutent. Tu la retires quand tu veux.',
      target: ['.mycv-share', '.mycv-tabs']
    }
  ]
}

const COVER_LETTER = {
  id: 'lettre',
  label: 'Guide de la lettre',
  paths: ['/lettre-motivation'],
  steps: () => [
    {
      pose: 'pointe',
      title: 'À qui écris-tu ?',
      text: 'Indique l’entreprise et le poste. Tes coordonnées viennent déjà de ton CV.',
      target: ['section[aria-labelledby="cover-letter-recipient-title"]']
    },
    {
      pose: 'astuce',
      title: 'Laisse l’IA rédiger',
      text: 'Colle l’annonce, puis touche « Rédiger la lettre avec l’IA ». Relis toujours avant d’envoyer.',
      target: ['section[aria-labelledby="cover-letter-offer-title"]']
    },
    {
      pose: 'bravo',
      title: 'Signe et télécharge',
      text: 'Dessine ta signature, puis touche « Exporter », en PDF ou en Word. Ta lettre est prête.'
    }
  ]
}

const MY_LETTERS = {
  id: 'mes-lettres',
  label: 'Guide de Mes lettres',
  paths: ['/mes-lettres'],
  steps: () => [
    {
      pose: 'presente',
      title: 'Toutes tes lettres',
      text: 'Une lettre par entreprise. Touche « Modifier » pour la rouvrir, ou télécharge-la en PDF ou en Word.',
      target: ['.letter-card', '.mycv-empty']
    },
    {
      pose: 'astuce',
      title: 'Gagne du temps',
      text: '« Copier pour une autre entreprise » reprend ta lettre : tu changes le nom et le poste, le reste est prêt.',
      target: ['.letter-card .mycv-row']
    }
  ]
}

const TEMPLATES = {
  id: 'modeles',
  label: 'Guide des modèles',
  paths: ['/', '/modeles', '/templates'],
  steps: ({ bell, install } = {}) => [
    {
      pose: 'presente',
      title: 'Trouve ton style',
      text: '12 modèles, tous faits pour être bien lus par les logiciels de recrutement. Filtre par catégorie.',
      target: ['.category-list-button', '.templates-filter-desktop']
    },
    ...bellFirst(bell),
    ...installNext(install),
    {
      pose: 'pointe',
      title: 'Touche « Utiliser ce modèle »',
      text: 'Tu arrives dans l’éditeur. Tu pourras changer de modèle plus tard sans rien perdre.',
      target: ['.templates-grid']
    },
    {
      pose: 'fete',
      title: 'Une pause ?',
      text: '« JOUER » lance « Licencié par SMS », mon jeu de bagarre de bureau.',
      target: ['.game-promo']
    }
  ]
}

const SETTINGS = {
  id: 'parametres',
  label: 'Guide des paramètres',
  paths: ['/parametres'],
  steps: ({ install } = {}) => [
    ...installNext(install),
    {
      pose: 'presente',
      title: 'Ta cloche',
      text: 'Active les notifications sur chaque appareil que tu utilises : ton téléphone et ton ordinateur se règlent chacun à part.',
      target: ['.settings-notifications']
    },
    {
      pose: 'pointe',
      title: 'Connecte ton Gmail',
      text: 'Tes candidatures partent de ta propre adresse, et tu les retrouves dans tes « Envoyés ».',
      target: ['.settings-gmail']
    },
    {
      pose: 'presente',
      title: 'Besoin d’aide ?',
      text: 'Écris-nous par e-mail ou sur WhatsApp.',
      target: ['.settings-support']
    },
    {
      pose: 'reflechit',
      title: 'Attention ici',
      text: 'Ce bouton efface tous tes CV, lettres et candidatures, sans retour possible.',
      target: ['.settings-danger']
    }
  ]
}

const RECRUIT = {
  id: 'recrutement',
  label: 'Guide du recrutement',
  paths: ['/recrutement'],
  steps: () => [
    {
      pose: 'presente',
      title: 'Qui cherches-tu ?',
      text: 'Écris un métier ou un service, ajoute une ville si tu veux, puis touche « Valider la recherche ».',
      target: ['.rec-filter', '.rec-quick']
    },
    {
      pose: 'pointe',
      title: 'Regarde les profils',
      text: 'Les plus proches de ta recherche viennent en premier. « Voir le CV » l’ouvre en entier, « Écrire » lance la discussion.',
      target: ['.rec-feed']
    },
    {
      pose: 'astuce',
      title: 'Trois parties',
      text: '« Profils » pour chercher, « Messages » pour discuter, « Mon profil » pour voir ce que les autres voient de toi.',
      target: ['.rec-nav', '.rec-bar']
    }
  ]
}

const RECRUIT_CHAT = {
  id: 'recrutement-messages',
  label: 'Guide des messages',
  paths: ['/recrutement/messages'],
  steps: () => [
    {
      pose: 'presente',
      title: 'Tes discussions',
      text: 'Touche une personne pour lire et répondre. Un point signale un message non lu, et la cloche te prévient.',
      target: ['.rec-side', '.rec-chat']
    },
    {
      pose: 'astuce',
      title: 'Un message de trop ?',
      text: 'Touche la petite corbeille sur ton message : il disparaît pour toi et pour l’autre personne.',
      target: ['.rec-bubble.is-mine', '.rec-chat']
    },
    {
      pose: 'reflechit',
      title: 'Reste prudent',
      text: 'On ne paie jamais pour avoir un emploi. Dans la discussion, « Bloquer » arrête les messages et « Signaler » prévient l’équipe douzCv.',
      target: ['.rec-chat-safety']
    }
  ]
}

const RECRUIT_PROFILE = {
  id: 'recrutement-profil',
  label: 'Guide de ton profil',
  paths: ['/recrutement/mon-profil'],
  steps: () => [
    {
      pose: 'presente',
      title: 'Ce que les autres voient',
      text: 'Le CV que tu partages se lit en entier, e-mail et téléphone compris. Tu ne veux pas les montrer ? Enlève-les du CV avant de l’envoyer.',
      target: ['.rec-mine']
    },
    {
      pose: 'astuce',
      title: 'Partager ou retirer',
      text: 'Tout se passe dans « Mes CV » : « Envoyer vers Recrutement » pour te montrer, « Retirer » pour disparaître aussitôt.',
      cta: { label: 'Ouvrir Mes CV', to: '/mes-cv' }
    }
  ]
}

export const TOURS = [WELCOME, APPLICATIONS_LOCKED, APPLICATIONS, EDITOR, MY_CVS, COVER_LETTER, MY_LETTERS, TEMPLATES, SETTINGS, RECRUIT, RECRUIT_CHAT, RECRUIT_PROFILE]
export const WELCOME_TOUR_ID = WELCOME.id

export const getTour = (id) => TOURS.find((tour) => tour.id === id) || null

/** Guide propre à la page (null si la page n'en a pas). ctx : { applicationsLocked }. */
export const tourForPath = (pathname, ctx = {}) => TOURS.find((tour) => (
  // Une discussion ouverte (/recrutement/messages/…) a le guide des messages.
  tour.paths?.includes(pathname.replace(/^(\/recrutement\/messages)\/.*/, '$1')) && (!tour.when || tour.when(ctx))
)) || null
