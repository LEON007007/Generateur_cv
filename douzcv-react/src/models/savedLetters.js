/** Mes lettres : règles sans base de données (nom proposé, copie pour une autre entreprise, expéditeur). */

const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim()
const SENDER_FIELDS = ['firstName', 'lastName', 'title', 'email', 'phone', 'location']
const TEXT_FIELDS = ['recipientName', 'companyName', 'recipientAddress', 'jobTitle', 'subject', 'salutation', 'body', 'closing', 'place', 'letterDate']

export const hasLetterText = (letter = {}) => Boolean((letter?.body || '').replace(/<[^>]*>/g, '').trim())

/** Coordonnées gardées avec la lettre : elle reste complète même si le CV est vidé ou supprimé. */
export const pickSender = (info = {}) => Object.fromEntries(SENDER_FIELDS.map((field) => [field, info[field] || '']))

/** Coordonnées à afficher : celles du CV en cours, sinon celles gardées avec la lettre. */
export function letterSender(personalInfo = {}, letter = {}) {
  const hasName = clean(`${personalInfo.firstName || ''}${personalInfo.lastName || ''}`)
  return hasName || !letter?.sender ? personalInfo : { ...personalInfo, ...letter.sender }
}

export function suggestLetterTitle(letter = {}) {
  const about = clean(letter.companyName) || clean(letter.jobTitle)
  return (about ? `Lettre – ${about}` : 'Ma lettre').slice(0, 80)
}

/**
 * Où ranger la lettre en cours ? Même entreprise : on met à jour la lettre déjà enregistrée (`id`).
 * Autre entreprise : une nouvelle, pour ne pas écraser celle de `otherCompany`.
 */
export function saveProposal(letter = {}) {
  const { savedAs } = letter
  const company = clean(letter.companyName)
  const isSame = Boolean(savedAs) && (!savedAs.company || !company || savedAs.company === company)
  return isSame
    ? { id: savedAs.id, title: savedAs.title, otherCompany: '' }
    : { id: null, title: suggestLetterTitle(letter), otherCompany: savedAs?.company || '' }
}

/** La lettre de l'éditeur est-elle déjà, mot pour mot, dans Mes lettres ? */
export function isLetterSaved(draft = {}, letters = []) {
  if (!hasLetterText(draft)) return true
  const saved = letters.find((letter) => letter.id === draft.savedAs?.id)
  return Boolean(saved) && TEXT_FIELDS.every((field) => (draft[field] || '') === (saved.coverLetter[field] || ''))
}

/**
 * La même lettre pour une autre entreprise ou un autre poste : le nom de l'entreprise est remplacé partout,
 * l'ancien destinataire et la date sont retirés (la date du jour s'affiche).
 */
export function adaptLetter(letter, { company = '', title = '' } = {}) {
  const from = clean(letter.companyName)
  const to = clean(company)
  const job = clean(title)
  const next = { ...letter, letterDate: '' }
  if (to && to !== from) {
    if (from) {
      // Mot entier seulement : « AB » ne doit pas toucher « ABonnement ».
      const name = new RegExp(`(^|[^\\p{L}\\p{N}])${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu')
      for (const field of ['subject', 'body', 'closing']) next[field] = (letter[field] || '').replace(name, (_, before) => before + to)
    }
    // « Monsieur Ndi » travaille dans l'ancienne entreprise.
    if (clean(letter.recipientName)) Object.assign(next, { salutation: '', closing: '' })
    Object.assign(next, { companyName: to, recipientName: '', recipientAddress: '', jobReference: '', jobDescription: '' })
  }
  if (job) Object.assign(next, { jobTitle: job, subject: `Candidature au poste de ${job}` })
  return next
}
