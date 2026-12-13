/**
 * Boîte de notifications : messages de l'Administration (table « notifications »)
 * plus le message de bienvenue, propre à chaque compte, daté de l'inscription.
 * « Lu » = envoyé avant la dernière ouverture de la cloche (unsafeMetadata.notificationsVuesLe).
 */
export const WELCOME_ID = 'bienvenue'

export function welcomeMessage(createdAt) {
  return {
    id: WELCOME_ID,
    title: 'Bienvenue sur DouzCv !',
    body: 'Merci de nous avoir rejoints. Choisissez un modèle, remplissez votre CV pas à pas, puis téléchargez-le en PDF. Le bouton « ? » vous guide sur chaque page. Les nouveautés et les messages de l’équipe arriveront ici.',
    created_at: new Date(createdAt || 0).toISOString()
  }
}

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
