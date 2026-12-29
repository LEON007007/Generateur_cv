/**
 * Boîte de notifications : messages de l'Administration (table « notifications »)
 * plus le message de bienvenue, propre à chaque compte, daté de l'inscription, et un message par envoi automatique.
 * « Lu » = envoyé avant la dernière ouverture de la cloche (unsafeMetadata.notificationsVuesLe).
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
    created_at: new Date(createdAt || 0).toISOString()
  }
}

const SENT = { sent: 'Message envoyé à', failed: 'Message non envoyé à', unknown: 'Message à vérifier, pour' }
/** Un message par candidature partie toute seule (table « auto_sends »). */
export const sendMessages = (sends = []) => sends.filter(({ status, sent_at: sentAt }) => sentAt && SENT[status]).map(({ id, status, mode, offer, note, sent_at: sentAt }) => ({
  id: `envoi-${id}`,
  isSend: true,
  title: mode === 'test' && status === 'sent' ? 'Essai : un message est dans votre boîte mail' : `${SENT[status]} ${offer.company || 'un recruteur'}`,
  body: [`${offer.title}.`, status === 'sent' ? 'Votre CV est joint.' : note].filter(Boolean).join(' '),
  created_at: sentAt
}))

/** Messages à afficher, du plus récent au plus ancien, avec `unread`. */
export function buildInbox({ rows = [], createdAt, seenAt }) {
  const signup = createdAt ? new Date(createdAt).getTime() : 0
  const seen = seenAt ? Date.parse(seenAt) : 0
  // Un message « pour tous » envoyé avant l'inscription ne concerne pas ce compte.
  const mine = rows.filter((row) => row.user_id || Date.parse(row.created_at) >= signup)
  return [...mine, welcomeMessage(createdAt)]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((message) => ({ ...message, unread: !(Date.parse(message.created_at) <= seen) }))
}
