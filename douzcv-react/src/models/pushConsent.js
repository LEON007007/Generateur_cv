/**
 * Comptes qui ont accepté les notifications sur cet appareil (identifiants séparés par une espace).
 * L'accord reste après une déconnexion : la personne n'est jamais redemandée. Sur un téléphone partagé, chacun donne le sien.
 */
const KEY = 'push-ok' // sans le préfixe « douzcv » : l'application efface au démarrage les anciennes clés douzcv*
const read = () => (localStorage.getItem(KEY) || '').split(' ').filter(Boolean)

export const hasConsent = (userId) => read().includes(userId)
export const addConsent = (userId) => localStorage.setItem(KEY, [...new Set([...read(), userId])].join(' '))
export const removeConsent = (userId) => localStorage.setItem(KEY, read().filter((id) => id !== userId).join(' '))
