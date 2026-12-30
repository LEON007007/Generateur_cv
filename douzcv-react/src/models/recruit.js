import { CV_FONTS } from './cvFonts.js'
import { yearsOfExperience } from './cvDates.js'
import { strictHtml } from './safeHtml.js'

/** Espace recrutement : mise en forme des CV partagés, des profils trouvés et des discussions. */

const text = (value, max = 200) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, max) : '')
const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : [])
const pick = (item, keys) => Object.fromEntries(keys.map((key) => [key, text(item?.[key])]))
const languageOf = (item) => (typeof item === 'string' ? { name: text(item, 60), level: '' } : { name: text(item?.name, 60), level: text(item?.level, 60) })

// Seulement ce que le CV affiche : ni chemin de photo, ni autre donnée du compte.
function publicContent(cv, html) {
  const entry = (keys) => (item, index) => ({ id: String(index), ...pick(item, keys), description: html(text(item?.description, 6000)) })
  return {
    personalInfo: {
      ...pick(cv?.personalInfo, ['firstName', 'lastName', 'title', 'email', 'phone', 'location']),
      summary: html(text(cv?.personalInfo?.summary, 6000))
    },
    experiences: list(cv?.experiences, 30).map(entry(['title', 'company', 'location', 'startDate', 'endDate'])),
    education: list(cv?.education, 30).map(entry(['degree', 'school', 'location', 'startDate', 'endDate'])),
    skills: list(cv?.skills, 60).map((skill) => text(skill, 80)).filter(Boolean),
    languages: list(cv?.languages, 20).map(languageOf).filter(({ name }) => name)
  }
}

/** CV privé → ligne `public_cvs`. */
export function toPublicRow(savedCv, photo = '', now = new Date()) {
  const { cv } = savedCv
  const content = publicContent(cv, (value) => value)
  const { firstName, lastName, title, location } = content.personalInfo
  const fullName = `${firstName} ${lastName}`.trim().slice(0, 120)
  if (!fullName || !title) throw new Error('Ajoutez votre nom et votre poste à ce CV avant de l’envoyer vers Recrutement.')
  if (JSON.stringify(content).length > 55000) throw new Error('Ce CV est trop long pour être partagé. Raccourcissez vos descriptions.')
  return {
    source_cv_id: savedCv.id,
    full_name: fullName,
    job_title: title.slice(0, 160),
    city: location.slice(0, 120),
    years: yearsOfExperience(content.experiences, now),
    skills: content.skills,
    languages: content.languages.map(({ name }) => name),
    content,
    template: cv.selectedTemplate,
    accent_color: cv.accentColor,
    font_family: cv.fontFamily,
    spacing: cv.spacing,
    photo
  }
}

/**
 * Ligne `public_cvs` → CV affichable. Le contenu vient d'une autre personne, qui peut écrire sa ligne sans passer
 * par l'application : chaque champ est donc revérifié ici, juste avant l'affichage.
 */
export function publicRowToCv(row) {
  const content = publicContent(row.content, strictHtml)
  return {
    ...content,
    personalInfo: { ...content.personalInfo, avatar: /^data:image\/(jpeg|png|webp);base64,/.test(row.photo) ? row.photo : '' },
    selectedTemplate: text(row.template),
    accentColor: /^#[0-9a-f]{6}$/i.test(row.accent_color) ? row.accent_color : '#1B3041',
    fontFamily: Object.hasOwn(CV_FONTS, row.font_family) ? row.font_family : 'Poppins',
    spacing: row.spacing
  }
}

export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '?'

/** Pourquoi ce profil est proposé. */
export function matchReason(row) {
  const reasons = [
    row.same_city && 'même ville',
    row.years > 0 && `${row.years} an${row.years > 1 ? 's' : ''} d’expérience`,
    row.skills_found?.length > 0 && `compétences trouvées : ${row.skills_found.join(', ')}`
  ].filter(Boolean).join(', ')
  return reasons ? `${reasons[0].toUpperCase()}${reasons.slice(1)}.` : 'Son métier correspond à votre recherche.'
}

/** Discussion vue par `me` : l'autre personne, et s'il reste un message non lu. */
export function toChat(row, me) {
  const seeker = row.seeker_id === me
  const readAt = Date.parse(seeker ? row.seeker_read_at : row.candidate_read_at)
  return {
    id: row.id,
    otherId: seeker ? row.candidate_id : row.seeker_id,
    name: seeker ? row.candidate_name : row.seeker_name,
    subject: row.subject,
    preview: row.last_body,
    mine: row.last_sender === me,
    at: row.last_message_at,
    // « -infinity » (jamais ouverte) n'est pas une date : la comparaison est fausse, donc non lu.
    unread: Boolean(row.last_sender) && row.last_sender !== me && !(Date.parse(row.last_message_at) <= readAt)
  }
}

const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
/** « il y a 5 minutes », « hier »… */
export function ago(date, now = Date.now()) {
  const minutes = Math.round((Date.parse(date) - now) / 60000)
  if (minutes > -1) return 'à l’instant'
  if (minutes > -60) return relative.format(minutes, 'minute')
  if (minutes > -1440) return relative.format(Math.round(minutes / 60), 'hour')
  return relative.format(Math.round(minutes / 1440), 'day')
}
