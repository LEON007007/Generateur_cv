/**
 * « Chaque matin » : choix des offres et texte du rapport quotidien (fonctions sans réseau, testées).
 * Conception : docs/superpowers/specs/2026-12-27-chaque-matin-design.md
 */
import { rankOffers } from '../../douzcv-react/src/controllers/offerRanking.js'
import { buildMatchProfile, scoreOffer } from '../../douzcv-react/src/controllers/jobMatchController.js'

const MAX_OFFERS = 10
const MIN_AI_SCORE = 50 // « métier proche » dans le barème de l'IA
const MIN_KEYWORD_SCORE = 30 // « moyen » dans le calcul par mots-clés
const REMOTE_CITY = 'teletravail'

const SITE_NAMES = {
  jobinfocamer: 'JobInfoCamer', emploicm: 'Emploi.cm', offreemploicm: 'Offre-emploi.cm', jobincamer: 'JobInCamer',
  cameroonjobs: 'CameroonJobs.net', minajobs: 'MinaJobs', cameroondesks: 'CameroonDesks', remotive: 'Remotive',
  educarriere: 'Educarriere', fne: 'FNE', africarrieres: 'Africarrières', onape: 'ONAPE', acpe: 'ACPE', jobberman: 'Jobberman'
}

const normalize = (value = '') => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'").toLowerCase().trim()
const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`

/** Jour précédent, « AAAA-MM-JJ ». */
export function dayBefore(day, count = 1) {
  return new Date(Date.parse(`${day}T00:00:00Z`) - count * 86400000).toISOString().slice(0, 10)
}

/**
 * Offres nouvelles pour la personne : publiées hier ou aujourd'hui (les annonces n'ont pas d'heure), non expirées,
 * jamais signalées (`seen`), au bon endroit. Une offre sans ville précise est gardée si le pays correspond.
 */
export function selectOffers({ offers, settings, seen = new Set(), today }) {
  const since = dayBefore(today)
  const country = normalize(settings.country)
  const city = normalize(settings.city)
  return offers.filter((offer) => {
    if (!offer.publishedAt || offer.publishedAt < since || (offer.expiresAt && offer.expiresAt < today) || seen.has(offer.id)) return false
    const place = normalize(offer.city)
    if (place === REMOTE_CITY) return Boolean(settings.remote)
    if (normalize(offer.country) !== country) return false
    return !city || !place || place === country || place.includes(city)
  })
}

/** Les offres proches du CV, les meilleures d'abord. `ai` : false si l'IA n'a pas répondu (tri par mots-clés). */
export async function rankForReport({ cv, offers, generate }) {
  const best = (scored, minimum) => scored.filter(({ score }) => score >= minimum).sort((a, b) => b.score - a.score).slice(0, MAX_OFFERS)
  if (!offers.length) return { offers: [], ai: true }
  try {
    const ranking = await rankOffers({ cv, offers, generate })
    return { offers: best(offers.map((offer) => ({ ...offer, score: ranking.get(offer.id)?.score ?? 0 })), MIN_AI_SCORE), ai: true }
  } catch (error) {
    console.warn('[matin] Classement IA indisponible :', error.message)
    const profile = buildMatchProfile(cv)
    return { offers: best(offers.map((offer) => ({ ...offer, score: scoreOffer(offer, profile).score })), MIN_KEYWORD_SCORE), ai: false }
  }
}

/** Pourquoi les candidatures automatiques sont en pause ('' si tout va bien). Mêmes conditions que envoi_claim (base). */
export function applyPause(settings, cvUpdatedAt, now = Date.now()) {
  if (settings.apply_failures >= 2) return 'Gmail a refusé deux envois de suite. Vérifiez la connexion à Gmail, puis enregistrez de nouveau vos réglages.'
  if (now - Date.parse(settings.last_seen_at) > 14 * 86400000) return 'vous n’avez pas ouvert douzCv depuis 14 jours. Ouvrez-le pour reprendre.'
  if (settings.pdf_for !== cvUpdatedAt) return 'votre CV a changé. Ouvrez douzCv pour préparer son nouveau PDF.'
  return ''
}

/** Partie du rapport sur les candidatures automatiques. */
function applySection({ mode, planned, sent, pause }) {
  if (mode === 'off') return ''
  const name = ({ title, company }) => `- ${title}${company ? `, ${company}` : ''}`
  const trial = mode === 'test' ? ' (essai : les e-mails arrivent chez vous, pas chez les recruteurs)' : ''
  return [
    sent.length ? `Candidatures parties depuis hier${trial} :\n${sent.map(name).join('\n')}` : '',
    pause ? `Candidatures automatiques en pause : ${pause}`
      : planned.length ? `Candidatures prévues aujourd’hui, une par heure au plus à partir de 8 h 10${trial} :\n${planned.map(name).join('\n')}`
        : 'Aucune candidature automatique aujourd’hui : aucune offre à la fois très proche de votre CV et avec une adresse de recruteur sûre.'
  ].filter(Boolean).join('\n\n')
}

/** Titre et texte du rapport. `cv` absent : la personne a supprimé le CV choisi. */
export function buildReport({ settings, cv, offers = [], ai = true, sites, failed = [], appUrl, apply = { mode: 'off' } }) {
  const place = [settings.city || settings.country, settings.remote ? 'télétravail' : ''].filter(Boolean).join(' et ')
  const read = sites - failed.length
  const foot = [
    failed.length && read ? `Sites qui n'ont pas répondu : ${failed.map((name) => SITE_NAMES[name] || name).join(', ')}.` : '',
    `Régler ou arrêter ce rapport : ${appUrl}/candidatures?onglet=matin`
  ].filter(Boolean).join('\n')
  const report = (title, ...parts) => ({ title, body: [...parts, cv ? applySection(apply) : '', foot].filter(Boolean).join('\n\n') })

  if (!cv) return report('Choisissez un CV pour recevoir vos offres', 'Le CV choisi pour votre rapport du matin n’existe plus. Choisissez-en un autre dans l’onglet « Chaque matin ».')
  if (!read) return report('Les sites d’emploi n’ont pas répondu ce matin', 'Aucun site n’a pu être lu : il y a peut-être des offres pour vous. Nous recommençons demain à 7 h.')
  if (!offers.length && read < sites / 2) {
    return report('Lecture incomplète des sites ce matin', `Seulement ${plural(read, 'site')} sur ${sites} ${read > 1 ? 'ont' : 'a'} répondu, et aucune offre proche de votre CV n’a été trouvée. Il y en a peut-être sur les autres sites. Nous recommençons demain à 7 h.`)
  }
  if (!offers.length) {
    return report('Rien de nouveau pour vous aujourd’hui', `${plural(read, 'site')} lu${read > 1 ? 's' : ''}, aucune nouvelle offre proche de votre CV depuis hier (${place}). Nous recommençons demain à 7 h.`)
  }
  const list = offers.map((offer, index) => [
    `${index + 1}. ${offer.title}${ai ? ` (${offer.score}/100)` : ''}`,
    `   ${[offer.company, offer.city, offer.city === offer.country ? '' : offer.country].filter(Boolean).join(', ')}`,
    offer.contactEmails?.length ? '   Candidature possible par e-mail' : '',
    `   ${offer.url}`
  ].filter(Boolean).join('\n'))
  return report(
    `Ce matin : ${offers.length > 1 ? `${offers.length} nouvelles offres` : 'une nouvelle offre'} pour vous`,
    `${plural(read, 'site')} lu${read > 1 ? 's' : ''} pour vous (${place}).${ai ? '' : ' L’IA était indisponible : tri par mots-clés, moins précis.'}`,
    ...list,
    `Postuler avec douzCv : ${appUrl}/candidatures`
  )
}
