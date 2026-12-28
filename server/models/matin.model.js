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
  if (now - Date.parse(settings.last_seen_at) > 48 * 3600000) return 'vous n’avez pas ouvert douzCv depuis 48 h. Ouvrez-le : les envois reprennent tout seuls.'
  if (settings.pdf_for !== cvUpdatedAt) return 'votre CV a changé. Ouvrez douzCv pour préparer son nouveau PDF.'
  return ''
}

/** Partie du rapport sur les candidatures automatiques. */
function applySection({ mode, planned, review = [], sent, pause }) {
  if (mode === 'off') return ''
  const name = ({ title, company }) => `- ${title}${company ? `, ${company}` : ''}`
  const trial = mode === 'test' ? ' (essai : les e-mails arrivent chez vous, pas chez les recruteurs)' : ''
  return [
    sent.length ? `Candidatures parties depuis hier${trial} :\n${sent.map(name).join('\n')}` : '',
    pause ? `Candidatures automatiques en pause : ${pause}`
      : planned.length ? `Candidatures prévues aujourd’hui, une par heure au plus à partir de 8 h 10${trial} :\n${planned.map(name).join('\n')}`
        : 'Aucune candidature automatique aujourd’hui : aucune offre à la fois très proche de votre CV et avec une adresse de recruteur sûre.',
    review.length ? `À valider par vous avant l’envoi${trial}, car l’adresse du recruteur est gratuite (Gmail, Yahoo…) :\n${review.map(name).join('\n')}\nLe message est prêt : ouvrez douzCv, onglet « Envoi automatique ».` : ''
  ].filter(Boolean).join('\n\n')
}

const HOUR = 3600000

/**
 * Notification du matin sur le téléphone : la chose la plus utile, une seule par jour. null s'il n'y a rien à dire.
 * `applying` : candidatures automatiques actives avec un CV ; `pause` : voir applyPause.
 */
export function morningPush({ offers, review, applying, pause, settings }, now = Date.now()) {
  const url = '/candidatures?onglet=matin'
  const away = now - Date.parse(settings.last_seen_at)
  const names = (list) => list.map(({ title, company }) => [title, company].filter(Boolean).join(', ')).join(' ; ')
  if (review.length) {
    return {
      title: review.length > 1 ? `${review.length} candidatures attendent votre accord` : 'Une candidature attend votre accord',
      body: `${names(review)}. Le message est prêt : lisez-le, puis envoyez.`,
      url
    }
  }
  if (applying && !pause && away > 24 * HOUR) {
    return { title: `Vos envois s’arrêtent dans ${Math.ceil((48 * HOUR - away) / HOUR)} h`, body: 'Ouvrez douzCv une fois : vos candidatures continuent de partir chaque jour.', url }
  }
  // Une seule fois, le premier matin de la pause.
  if (applying && settings.apply_failures < 2 && away > 48 * HOUR && away <= 72 * HOUR) {
    return { title: 'Vos envois automatiques sont en pause', body: 'Vous n’avez pas ouvert douzCv depuis 48 h. Ouvrez-le : ils reprennent tout seuls.', url }
  }
  if (!offers.length) return null
  return { title: offers.length > 1 ? `${offers.length} offres pour vous ce matin` : 'Une offre pour vous ce matin', body: `${names(offers.slice(0, 2))}${offers.length > 2 ? '…' : '.'}`, url }
}

const escape = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** E-mail du rapport : tableaux et styles en ligne, seuls lus par toutes les messageries. Tout texte extérieur est échappé. */
export function reportHtml({ report, offers, planned = [], review = [], sent = [], mode = 'off' }) {
  const INK = '#0B1320'
  const badge = (text, color, background) => `<span style="display:inline-block;padding:3px 9px;border-radius:99px;font-size:12px;font-weight:bold;color:${color};background:${background}">${text}</span>`
  const plannedUrls = new Set(planned.map((offer) => offer.url))
  const reviewUrls = new Set(review.map((offer) => offer.url))
  const card = (offer) => `<tr><td style="padding:0 0 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E3E0D8;border-radius:12px;background:#FFFFFF"><tr>
<td style="padding:16px 18px"><a href="${escape(offer.url)}" style="color:${INK};font-size:17px;font-weight:bold;text-decoration:none">${escape(offer.title)}</a>
<div style="margin:4px 0 10px;color:#566273;font-size:14px">${escape([offer.company, offer.city, offer.source].filter(Boolean).join(' · '))}</div>
${plannedUrls.has(offer.url) ? badge(mode === 'test' ? 'Essai prévu aujourd’hui' : 'Candidature prévue aujourd’hui', INK, '#FFE14D') : reviewUrls.has(offer.url) ? badge('Prête, à valider par vous', INK, '#FFE14D') : badge('À vous de postuler', '#3B4757', '#ECEBE7')}</td>
<td width="70" align="center" style="padding:16px 14px 16px 0;color:${INK};font-size:26px;font-weight:bold">${offer.score}<div style="color:#566273;font-size:11px;font-weight:normal">sur 100</div></td></tr></table></td></tr>`
  // Texte du rapport sans la liste des offres, déjà en cartes, ni les adresses, déjà en boutons.
  const notes = report.body.split('\n\n').filter((part) => !/^\d+\. |^Postuler avec/.test(part)).map((part) => part.split('\n').filter((line) => !/^Régler ou/.test(line)).join('\n')).filter(Boolean)
  const button = (label, url, dark) => `<a href="${escape(url)}" style="display:inline-block;margin:0 8px 8px 0;padding:13px 22px;border-radius:99px;font-size:15px;font-weight:bold;text-decoration:none;color:${dark ? '#FFE14D' : INK};background:${dark ? INK : '#FFE14D'}">${label}</a>`
  const link = report.body.match(/https?:\/\/\S+\?onglet=matin/)?.[0] || ''
  return `<div style="margin:0;padding:24px 12px;background:#ECEBE7;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto">
<tr><td style="padding:26px 24px;border-radius:16px 16px 0 0;background:${INK}"><div style="color:#FFE14D;font-size:14px;font-weight:bold">douzCv, votre rapport de 7 h</div>
<div style="margin-top:8px;color:#FFFFFF;font-size:26px;line-height:1.25;font-weight:bold">${escape(report.title)}</div>
<div style="margin-top:12px;color:#C9D2DD;font-size:15px">${offers.length} offre${offers.length > 1 ? 's' : ''} pour vous${mode === 'off' ? '' : `, ${sent.length} candidature${sent.length > 1 ? 's' : ''} partie${sent.length > 1 ? 's' : ''} depuis hier`}</div></td></tr>
<tr><td style="padding:22px 20px 10px;background:#FFFDF8"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${offers.map(card).join('')}</table>
${notes.map((note) => `<p style="margin:0 0 14px;color:#3B4757;font-size:14.5px;line-height:1.55">${escape(note).replace(/\n/g, '<br>')}</p>`).join('')}</td></tr>
<tr><td style="padding:6px 20px 22px;border-radius:0 0 16px 16px;background:#FFFDF8">${review.length ? button(`Valider ${plural(review.length, 'candidature')}`, link) : ''}${button('Voir les offres', link.replace('?onglet=matin', ''))}${button('Régler ou arrêter', link, true)}</td></tr></table></div>`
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

  if (!cv) return report('Choisissez un CV pour recevoir vos offres', 'Le CV choisi pour votre rapport du matin n’existe plus. Choisissez-en un autre dans l’onglet « Envoi automatique ».')
  if (!read) return report('Les sites d’emploi n’ont pas répondu ce matin', 'Aucun site n’a pu être lu : il y a peut-être des offres pour vous. Nous recommençons demain à 7 h.')
  if (!offers.length && read < sites / 2) {
    return report('Lecture incomplète des sites ce matin', `Seulement ${plural(read, 'site')} sur ${sites} ${read > 1 ? 'ont' : 'a'} répondu. Rien de proche de votre CV pour l’instant, même parmi les offres déjà connues. Nous recommençons demain à 7 h.`)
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
