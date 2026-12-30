/**
 * Boîte de notifications : messages de l'Administration (table « notifications »)
 * plus le message de bienvenue, propre à chaque compte, daté de l'inscription, et un message par envoi automatique.
 * « Lu » = envoyé avant la dernière ouverture de la cloche (unsafeMetadata.notificationsVuesLe).
 * `links` : où mène la notification. Celles que la personne a retirées sont dans unsafeMetadata.notificationsRetirees.
 */
export const WELCOME_ID = 'bienvenue'

export function welcomeMessage(createdAt) {
  return {
    id: WELCOME_ID,
    title: 'Bienvenue sur DouzCv !',
    body: [
      'Merci de nous avoir rejoints. Voici ce que vous pouvez faire ici :',
      '• Créer votre CV : 12 modèles, ou importez celui que vous avez déjà.',
      '• Trouver des offres : douzCv lit plus de 50 sites d’emploi en Afrique et met en premier celles qui vont avec votre CV.',
      '• Postuler plus vite : lettre écrite avec l’IA, CV adapté à l’offre et, si vous l’activez, envoi automatique chaque matin.',
      '• Recruter ou vous faire trouver : partagez un CV dans « Recrutement » et écrivez-vous dans l’application.',
      'Le bouton « ? » explique chaque page. Vos messages et les nouveautés arriveront ici.'
    ].join('\n'),
    links: [{ to: '/modeles', label: 'Créer mon CV' }, { to: '/candidatures', label: 'Voir les offres' }, { to: '/recrutement', label: 'Aller dans Recrutement' }],
    created_at: new Date(createdAt || 0).toISOString()
  }
}

const SENT = { sent: 'Message envoyé à', failed: 'Message non envoyé à', unknown: 'Message à vérifier, pour' }
/** Un message par candidature partie toute seule (table « auto_sends »). */
export const sendMessages = (sends = []) => sends.filter(({ status, sent_at: sentAt }) => sentAt && SENT[status]).map(({ id, status, mode, offer, note, sent_at: sentAt }) => ({
  id: `envoi-${id}`,
  isSend: true,
  title: mode === 'test' && status === 'sent' ? 'Essai : un message est dans votre boîte mail' : `${SENT[status]} ${offer.company || 'un recruteur'}`,
  links: [{ to: `/candidatures?onglet=matin&voir=envoi-${id}`, label: 'Voir le message' }],
  body: [`${offer.title}.`, status === 'sent' ? 'Votre CV est joint.' : note].filter(Boolean).join(' '),
  created_at: sentAt
}))

/** Un rapport du matin mène à ses offres. */
export const reportMessages = (reports = []) => reports.map((report) => ({ ...report, links: [{ to: `/candidatures?onglet=matin&voir=rapport-${report.id}`, label: 'Voir les offres' }] }))

const KEPT_IDS = 60
/** Retirées par la personne : tout jusqu'à la date `avant` (« Tout vider »), puis une par une (`ids`). */
export const isRemoved = ({ id, created_at: at }, { avant, ids = [] } = {}) => Date.parse(at) <= Date.parse(avant) || ids.includes(id)
// shortcut: 60 retirées une par une au plus (un compte Clerk garde 8 Ko) ; au-delà les plus anciennes reviendraient, passer à une table.
export const removeOne = (removed, { id }) => ({ ...removed, ids: [...(removed?.ids || []), id].slice(-KEPT_IDS) })
/** « Tout vider » : jusqu'à la plus récente affichée, pour ne jamais cacher une nouvelle, même si l'horloge du téléphone est fausse. */
export const removeAll = (removed, shown) => ({ ...removed, avant: new Date(Math.max(...shown.map((item) => Date.parse(item.created_at)))).toISOString() })

/** Texte d'un message de l'équipe → morceaux { text, url? } : une adresse web se touche. */
export const splitLinks = (text = '') => text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)»”’'\]])/).map((part, index) => (index % 2 ? { text: part, url: part } : { text: part })).filter((part) => part.text)

/** Messages à afficher, du plus récent au plus ancien, avec `unread`. */
export function buildInbox({ rows = [], createdAt, seenAt, removed }) {
  const signup = createdAt ? new Date(createdAt).getTime() : 0
  const seen = seenAt ? Date.parse(seenAt) : 0
  // Un message « pour tous » envoyé avant l'inscription ne concerne pas ce compte.
  const mine = rows.filter((row) => row.user_id || Date.parse(row.created_at) >= signup)
  return [...mine, welcomeMessage(createdAt)]
    .filter((message) => !isRemoved(message, removed))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((message) => ({ ...message, unread: !(Date.parse(message.created_at) <= seen) }))
}
