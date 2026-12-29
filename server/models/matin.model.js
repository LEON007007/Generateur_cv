/**
 * « Chaque matin » : choix des offres et texte du rapport quotidien (fonctions sans réseau, testées).
 * Conception : docs/superpowers/specs/2026-12-27-chaque-matin-design.md
 */
import { rankOffers } from '../../douzcv-react/src/controllers/offerRanking.js'
import { buildMatchProfile, scoreOffer } from '../../douzcv-react/src/controllers/jobMatchController.js'
import { applyBlock, contactEmail } from './candidature.model.js'

const MAX_OFFERS = 10
const MIN_AI_SCORE = 50 // « métier proche » dans le barème de l'IA
const MIN_KEYWORD_SCORE = 30 // « moyen » dans le calcul par mots-clés
const REMOTE_CITY = 'teletravail'

// Une offre reste ouverte plusieurs semaines : regarder deux semaines évite les matins vides (week-ends, fêtes).
const WINDOW_DAYS = 14
// Un rapport plus ancien ne contient plus aucune offre encore dans la fenêtre.
export const SEEN_DAYS = WINDOW_DAYS + 1

const normalize = (value = '') => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'").toLowerCase().trim()
const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`

/** Jour précédent, « AAAA-MM-JJ ». */
export function dayBefore(day, count = 1) {
  return new Date(Date.parse(`${day}T00:00:00Z`) - count * 86400000).toISOString().slice(0, 10)
}

/**
 * Offres encore ouvertes, publiées depuis deux semaines. `near` : au bon endroit (ville et pays choisis, ou télétravail accepté) ;
 * les autres sont montrées ensuite, comme dans l'onglet « Offres », mais douzCv n'y postule jamais tout seul.
 * Une offre sans ville précise est au bon endroit si le pays correspond.
 */
export function selectOffers({ offers, settings, today }) {
  const since = dayBefore(today, WINDOW_DAYS)
  const country = normalize(settings.country)
  const city = normalize(settings.city)
  const isNear = (offer) => {
    const place = normalize(offer.city)
    if (place === REMOTE_CITY) return true
    return normalize(offer.country) === country && (!city || !place || place === country || place.includes(city))
  }
  return offers
    .filter((offer) => offer.publishedAt && offer.publishedAt >= since && !(offer.expiresAt && offer.expiresAt < today) && (settings.remote || normalize(offer.city) !== REMOTE_CITY))
    .map((offer) => ({ ...offer, near: isNear(offer) }))
}

/**
 * Toutes les offres proches du CV : au bon endroit d'abord, puis les mieux notées. L'IA note 90 offres par demande : celles où douzCv
 * peut écrire ont la leur, sinon une partie n'était jamais lue et la journée d'envois restait vide. `ai` : false si l'IA n'a pas répondu (tri par mots-clés).
 * `scored` : toutes les offres notées, même loin du CV (candidatures spontanées).
 */
export async function rankForReport({ cv, offers, generate }) {
  const best = (scored, minimum) => scored.filter(({ score }) => score >= minimum).sort((a, b) => Number(b.near) - Number(a.near) || b.score - a.score)
  if (!offers.length) return { offers: [], scored: [], ai: true }
  const canWrite = (offer) => offer.near !== false && Boolean(contactEmail(offer))
  try {
    const rankings = await Promise.all([offers.filter(canWrite), offers.filter((offer) => !canWrite(offer))].map((list) => rankOffers({ cv, offers: list, generate })))
    const ranking = new Map(rankings.flatMap((part) => [...part]))
    const scored = offers.map((offer) => ({ ...offer, score: ranking.get(offer.id)?.score ?? 0, reason: ranking.get(offer.id)?.reason || '' }))
    return { offers: best(scored, MIN_AI_SCORE), scored, ai: true }
  } catch (error) {
    console.warn('[matin] Classement IA indisponible :', error.message)
    const profile = buildMatchProfile(cv)
    return { offers: best(offers.map((offer) => ({ ...offer, score: scoreOffer(offer, profile).score })), MIN_KEYWORD_SCORE), scored: [], ai: false }
  }
}

/**
 * Offres du rapport : d'abord celles où une candidature part ou attend un accord, puis celles jamais montrées (`seen` : déjà signalées).
 * `plan` dit ce que douzCv en fait : 'auto', 'review', 'same' (même recruteur qu'une autre), 'later' (un prochain matin), ou la raison d'applyBlock. '' si rien n'est demandé.
 */
export function pickOffers({ ranked, seen = new Set(), planned = [], review = [], applied, contacted, canApply = false }) {
  const plans = new Map([...planned.map((offer) => [offer.id, 'auto']), ...review.map((offer) => [offer.id, 'review'])])
  const taken = new Set([...planned, ...review].map((offer) => offer.to?.toLowerCase()))
  const acted = ranked.filter((offer) => plans.has(offer.id))
  const fresh = ranked.filter((offer) => !plans.has(offer.id) && !seen.has(offer.id))
  return [...acted, ...fresh].slice(0, Math.max(MAX_OFFERS, acted.length)).map((offer) => {
    const block = applyBlock(offer, { applied, contacted })
    // L'alerte « demande de l'argent » reste affichée même quand la personne postule elle-même.
    return { ...offer, plan: plans.get(offer.id) || (canApply ? block || (applyBlock(offer, { contacted: taken }) ? 'same' : 'later') : block === 'scam' ? block : '') }
  })
}

/** Pourquoi les candidatures automatiques sont en pause ('' si tout va bien). Mêmes conditions que envoi_claim (base). */
export function applyPause(settings, cvUpdatedAt, now = Date.now()) {
  if (settings.apply_failures >= 2) return 'Gmail a refusé deux envois de suite. Vérifiez la connexion à Gmail, puis enregistrez de nouveau vos réglages.'
  if (now - Date.parse(settings.last_seen_at) > 48 * 3600000) return 'vous n’avez pas ouvert douzCv depuis 48 h. Ouvrez-le : les envois reprennent tout seuls.'
  if (settings.pdf_for !== cvUpdatedAt) return 'votre CV a changé. Ouvrez douzCv pour préparer son nouveau PDF.'
  return ''
}

const WHY_NOT = {
  mail: (count) => `${count} ne donne${count > 1 ? 'nt' : ''} pas l’e-mail du recruteur`,
  score: (count) => `${count} ${count > 1 ? 'sont' : 'est'} un peu loin de votre CV (moins de 75 sur 100)`,
  place: (count) => `${count} ${count > 1 ? 'sont' : 'est'} en dehors du lieu choisi`,
  done: (count) => `${count} vien${count > 1 ? 'nent' : 't'} d’un recruteur à qui vous avez déjà écrit`,
  scam: (count) => `${count} demande${count > 1 ? 'nt' : ''} de l’argent : méfiez-vous`
}

/** Partie du rapport sur les candidatures automatiques. */
function applySection({ mode, planned, review = [], sent, pause }, offers) {
  if (mode === 'off') return ''
  const name = ({ title, company }) => `- ${title}${company ? `, ${company}` : ''}`
  const trial = mode === 'test' ? ' (essai : les e-mails arrivent chez vous, pas chez les recruteurs)' : ''
  const reasons = Object.entries(WHY_NOT).map(([plan, text]) => [offers.filter((offer) => offer.plan === plan).length, text]).filter(([count]) => count).map(([count, text]) => text(count))
  return [
    sent.length ? `Candidatures parties depuis hier${trial} :\n${sent.map(name).join('\n')}` : '',
    pause ? `Candidatures automatiques en pause : ${pause}`
      : planned.length ? `Candidatures prévues aujourd’hui, une par heure au plus, entre 8 h 10 et 18 h 10${trial} :\n${planned.map(name).join('\n')}`
        : review.length ? '' : `Aucune candidature ne part toute seule aujourd’hui.${reasons.length ? ` Parmi vos offres : ${reasons.join(' ; ')}.` : ''}`,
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

const INK = '#0B1320'
const YELLOW = '#FFE14D'
const SOFT = '#566273'

// Étiquette d'une offre à laquelle douzCv ne postule pas ce matin : [texte, couleur du texte, fond].
const PLAN_LABELS = {
  same: ['Même recruteur : un seul message lui est envoyé', '#3B4757', '#ECEBE7'],
  later: ['Nous postulerons un prochain matin', '#116B35', '#DCFCE7'],
  done: ['Vous avez déjà écrit à ce recruteur', '#116B35', '#DCFCE7'],
  scam: ['Méfiez-vous : cette annonce parle d’argent à verser', '#8A1C12', '#FDE4E1']
}

const ago = (day, today) => {
  const days = Math.round((Date.parse(today) - Date.parse(day)) / 86400000)
  return days <= 0 ? 'publiée aujourd’hui' : days === 1 ? 'publiée hier' : `publiée il y a ${days} jours`
}

/**
 * E-mail du rapport : tableaux et styles en ligne, seuls lus par toutes les messageries. Tout texte extérieur est échappé.
 * Ordre : le résumé, ce qui attend la personne, ses offres, puis les réglages.
 */
export function reportHtml({ report, offers, spontaneous = [], sent = [], mode = 'off', pause = '', stats, today, appUrl }) {
  const link = `${appUrl}/candidatures?onglet=matin`
  const button = (label, url) => `<a href="${escape(url)}" style="display:inline-block;padding:12px 22px;border-radius:99px;font-size:15px;font-weight:bold;text-decoration:none;color:${INK};background:${YELLOW}">${label}</a>`
  const row = (content, padding = '0 0 14px') => `<tr><td style="padding:${padding}">${content}</td></tr>`
  const box = (content, background, color = INK) => row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:18px 20px;border-radius:14px;color:${color};background:${background};font-size:16px;line-height:1.5">${content}</td></tr></table>`, '0 0 18px')
  const heading = (text) => row(`<h2 style="margin:0;color:${INK};font-size:18px;line-height:1.3">${text}</h2>`, '10px 0 12px')
  const card = (offer) => {
    const [label, color, background] = PLAN_LABELS[offer.plan] || (mode !== 'off' && offer.plan !== 'auto' ? ['À vous de postuler', '#3B4757', '#ECEBE7'] : [])
    return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #D9D5CA;border-radius:14px;background:#FFFFFF"><tr>
<td style="padding:16px 8px 16px 16px;vertical-align:top"><a href="${escape(offer.url)}" style="color:${INK};font-size:16.5px;line-height:1.35;font-weight:bold;text-decoration:none">${escape(offer.title)}</a>
<div style="margin:5px 0 0;color:${INK};font-size:15px;line-height:1.45">${escape([offer.company, offer.city].filter(Boolean).join(', '))}</div>
<div style="margin:2px 0 0;color:${SOFT};font-size:14px;line-height:1.45">${offer.publishedAt ? ago(offer.publishedAt, today).replace('publiée', 'Publiée') : ''}</div>
${offer.reason ? `<div style="margin:8px 0 0;color:#116B35;font-size:14.5px;line-height:1.45">${escape(offer.reason)}</div>` : ''}
${label ? `<div style="margin:12px 0 0"><span style="display:inline-block;padding:5px 12px;border-radius:14px;font-size:13px;line-height:1.35;font-weight:bold;color:${color};background:${background}">${label}</span></div>` : ''}
<div style="margin:12px 0 0"><a href="${escape(offer.url)}" style="color:${INK};font-size:15px;font-weight:bold;text-decoration:underline">Voir l’annonce</a></div></td>
<td width="64" align="center" style="padding:16px 14px 16px 0;vertical-align:top;color:${INK}"><div style="font-size:21px;line-height:1.2;font-weight:bold">${offer.score}</div><div style="color:${SOFT};font-size:12px">sur 100</div></td></tr></table>`, '0 0 12px')
  }
  const figure = (value, label) => `<td width="33%" valign="top" style="padding:12px 8px 0 0;color:${INK}"><div style="font-size:20px;line-height:1.2;font-weight:bold">${value}</div><div style="color:${SOFT};font-size:13px;line-height:1.35">${label}</div></td>`
  const many = (value) => (value > 1 ? 's' : '')
  const section = (title, list, note = '') => (list.length ? heading(title) + (note && row(`<div style="color:${SOFT};font-size:15px;line-height:1.45">${note}</div>`, '0 0 12px')) + list.map(card).join('') : '')
  const waiting = offers.filter((offer) => offer.plan === 'review')
  const ours = offers.filter((offer) => offer.plan === 'auto')
  const others = offers.filter((offer) => !['auto', 'review'].includes(offer.plan))
  return `<div style="display:none;max-height:0;overflow:hidden">${escape(offers.slice(0, 3).map((offer) => offer.title).join(', ') || 'Nous recommençons demain à 7 h.')}</div>
<div style="margin:0;padding:20px 10px;background:#ECEBE7;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto">
<tr><td style="padding:22px 20px 16px;border-radius:18px 18px 0 0;border-bottom:1px solid #E3E0D8;background:#FFFFFF"><span style="display:inline-block;padding:3px 9px;border-radius:7px;color:${INK};background:${YELLOW};font-size:14px;font-weight:bold">douzCv</span>
<h1 style="margin:12px 0 0;color:${INK};font-size:23px;line-height:1.25;font-weight:bold">${escape(report.title)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:2px"><tr>${figure(offers.length, `offre${many(offers.length)} pour vous`)}${mode === 'off' ? figure(stats.open, `annonce${many(stats.open)} ouverte${many(stats.open)}`) : figure(sent.length, `candidature${many(sent.length)} partie${many(sent.length)} depuis hier`)}${figure(`${stats.read}/${stats.sites}`, 'sites lus')}</tr></table></td></tr>
<tr><td style="padding:20px 16px 8px;background:#FFFFFF"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${pause ? box(`<b style="font-size:18px">Vos envois sont en pause</b><br>${escape(pause.charAt(0).toUpperCase() + pause.slice(1))}<br><br>${button('Reprendre les envois', link)}`, '#FDE4E1') : ''}
${waiting.length ? box(`<b style="font-size:18px">${waiting.length > 1 ? `${waiting.length} candidatures attendent` : 'Une candidature attend'} votre accord</b><br>${waiting.map(({ title, company }) => `<div style="margin:10px 0 0;padding:10px 0 0;border-top:1px solid #F0D98A"><b>${escape(title)}</b>${company ? `<br>${escape(company)}` : ''}</div>`).join('')}<div style="margin:14px 0 16px">Le recruteur utilise une adresse gratuite (Gmail, Yahoo…). Le message est prêt : lisez-le, puis envoyez-le.</div>${button('Lire et envoyer', link)}`, '#FFFBEA') : ''}
${section(mode === 'test' ? 'Nous vous envoyons ces essais aujourd’hui' : 'Nous postulons pour vous aujourd’hui', ours, 'Un message par heure au plus, entre 8 h 10 et 18 h 10.')}
${spontaneous.length ? box(`<b style="font-size:17px">${spontaneous.length > 1 ? `${spontaneous.length} candidatures spontanées` : 'Une candidature spontanée'} aujourd’hui</b><br>Ces entreprises recrutent en ce moment pour un autre poste. Nous leur proposons votre profil.<br><br>${spontaneous.map(({ company }) => escape(company)).join('<br>')}`, '#F1F0EB') : ''}
${section(waiting.length || ours.length ? 'Vos autres offres' : 'Vos offres', others.filter((offer) => offer.near !== false))}
${section('Ailleurs et dans les pays voisins', others.filter((offer) => offer.near === false))}
${offers.length ? '' : box(escape(report.body.split('\n\n')[0]), '#F1F0EB')}
${sent.length ? box(`<b style="font-size:17px">${mode === 'test' ? 'Essais reçus depuis hier' : 'Candidatures parties depuis hier'}</b><br>${sent.map(({ title, company }) => escape([title, company].filter(Boolean).join(', '))).join('<br>')}`, '#DCFCE7') : ''}
${row(button(offers.length ? 'Ouvrir mes offres' : 'Voir toutes les offres', offers.length ? link : `${appUrl}/candidatures`), '8px 0 18px')}</table></td></tr>
<tr><td style="padding:16px 22px 22px;border-radius:0 0 18px 18px;background:#F1F0EB;color:${SOFT};font-size:14px;line-height:1.55">Vous recevez ce message chaque matin à 7 h. <a href="${escape(link)}" style="color:${INK};font-weight:bold">Régler ou arrêter</a></td></tr></table></div>`
}

const again = 'Tout repart tout seul le lendemain à 7 h.'
/**
 * Ce qui empêche l'envoi automatique de tourner, à dire à la personne. Mêmes conditions que l'écran (blockedBy).
 * `push` : sur le téléphone ; `title` et `body` : le rapport du jour, gardé dans la cloche.
 */
export const PAUSES = {
  noCv: {
    title: 'En pause : choisissez un CV',
    body: `Ce matin, douzCv n’a rien cherché et rien envoyé : le CV choisi n’existe plus. Choisissez-en un autre dans l’onglet « Envoi automatique ». ${again}`,
    push: 'Le CV choisi n’existe plus. Choisissez-en un autre : tout repart tout seul.'
  },
  cv: {
    title: 'En pause : votre CV n’est pas terminé',
    body: `Ce matin, douzCv n’a rien cherché et rien envoyé : votre CV n’est pas rempli à 100 %. Terminez-le dans « Mes CV ». ${again}`,
    push: 'Votre CV n’est pas rempli à 100 %. Terminez-le : tout repart tout seul.'
  },
  gmail: {
    title: 'En pause : connectez votre Gmail',
    body: `Ce matin, douzCv n’a rien cherché et rien envoyé : votre Gmail n’est pas connecté. C’est là que vos offres arrivent, et c’est de là que partent vos messages. Connectez-le dans l’onglet « Envoi automatique », et cochez bien « Envoyer des e-mails en votre nom ». ${again}`,
    push: 'Vos offres arrivent dans votre Gmail et vos messages en partent. Connectez-le : tout repart tout seul.'
  }
}

/** Titre et texte du rapport. */
export function buildReport({ settings, offers = [], open = 0, matching = offers.length, ai = true, sites, failed = [], appUrl, apply = { mode: 'off' } }) {
  const place = [settings.city || settings.country, settings.remote ? 'télétravail' : ''].filter(Boolean).join(' et ')
  const read = sites - failed.length
  const foot = [
    failed.length && read ? `${plural(failed.length, 'site')} sans réponse, relu${failed.length > 1 ? 's' : ''} demain.` : '',
    `Régler ou arrêter ce rapport : ${appUrl}/candidatures?onglet=matin`
  ].filter(Boolean).join('\n')
  const report = (title, ...parts) => ({ title, body: [...parts, applySection(apply, offers), foot].filter(Boolean).join('\n\n') })

  if (!read) return report('Les sites d’emploi n’ont pas répondu ce matin', 'Aucun site n’a pu être lu : il y a peut-être des offres pour vous. Nous recommençons demain à 7 h.')
  if (!offers.length && read < sites / 2) {
    return report('Lecture incomplète des sites ce matin', `Seulement ${plural(read, 'site')} sur ${sites} ${read > 1 ? 'ont' : 'a'} répondu. Rien pour votre métier dans ce que nous avons pu lire. Nous recommençons demain à 7 h.`)
  }
  if (!offers.length) {
    return report('Rien de nouveau pour vous aujourd’hui', `${plural(read, 'site')} lu${read > 1 ? 's' : ''} et ${plural(open, 'annonce')} ouverte${open > 1 ? 's' : ''}, mais aucune nouvelle pour votre métier (${place}). Nous recommençons demain à 7 h.`)
  }
  const list = offers.map((offer, index) => [
    `${index + 1}. ${offer.title}${ai ? ` (${offer.score}/100)` : ''}`,
    `   ${[offer.company, offer.city, offer.city === offer.country ? '' : offer.country].filter(Boolean).join(', ')}`,
    offer.contactEmails?.length ? '   Candidature possible par e-mail' : '',
    `   ${offer.url}`
  ].filter(Boolean).join('\n'))
  return report(
    `Ce matin : ${offers.length > 1 ? `${offers.length} offres` : 'une offre'} pour vous`,
    `${plural(read, 'site')} lu${read > 1 ? 's' : ''} et ${plural(open, 'annonce')} ouverte${open > 1 ? 's' : ''} pour vous (${place}).${matching > offers.length ? ` ${matching} vous ressemblent : voici les ${offers.length} premières.` : ''}${ai ? '' : ' L’IA était indisponible : tri par mots-clés, moins précis.'}`,
    ...list,
    `Postuler avec douzCv : ${appUrl}/candidatures`
  )
}
