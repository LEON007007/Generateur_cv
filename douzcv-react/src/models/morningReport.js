export const SEND_STATUS = {
  review: 'À valider', queued: 'Prévue', sending: 'En cours', sent: 'Envoyée', failed: 'Non envoyée', skipped: 'Écartée', unknown: 'À vérifier'
}

// `plan` d'une offre, calculé par le serveur (pickOffers) : ce que douzCv en fait.
// 'review' n'y est pas : sans candidature enregistrée (offres regardées à l'instant, message ignoré ou expiré), il n'y a rien à valider à l'écran.
const PLANS = {
  auto: { label: 'Nous postulons', tone: 'queued' },
  same: { label: 'Même recruteur : un seul message', tone: 'manual' },
  later: { label: 'Un prochain matin', tone: 'later' },
  done: { label: 'Recruteur déjà contacté', tone: 'later' },
  scam: { label: 'Méfiez-vous : argent demandé', tone: 'scam' },
  mail: { label: 'À vous : pas d’e-mail du recruteur', tone: 'manual' }
}

/**
 * Étiquette d'une offre du rapport. La candidature réelle (`send`), si elle existe, l'emporte sur la prévision ; puis celle que la personne a faite elle-même.
 * `canPrepare` : douzCv n'écrira pas lui-même au recruteur, il prépare le message et la personne postule.
 */
export const offerAction = ({ plan }, send, isApplied) => (send
  ? { label: `${SEND_STATUS[send.status]}${send.mode === 'test' ? ' (essai)' : ''}`, tone: send.status }
  : isApplied ? { label: 'Vous avez postulé', tone: 'sent' }
  : { ...(PLANS[plan] || { label: 'À vous de postuler', tone: 'manual' }), ...((plan === 'mail' || !PLANS[plan]) && { canPrepare: true }) })

/** Candidatures prêtes qui attendent l'accord de la personne. Le serveur applique la même limite de 48 h (REVIEW_HOURS). */
export const pendingReviews = (sends, { enabled, apply_mode: mode }, now = Date.now()) => (
  enabled ? sends.filter((send) => send.status === 'review' && send.mode === mode && now - Date.parse(send.created_at) < 48 * 3600000) : []
)

/**
 * Texte d'un rapport (écrit par server/models/matin.model.js) → éléments à dessiner :
 * les offres sont déjà des données (avec leur étiquette), on ne garde du texte que les informations, sans liste ni adresse web.
 */
export function readReport({ body = '' }) {
  const parts = body.split('\n\n').map((part) => part.split('\n').filter((line) => !/^Régler ou arrêter/.test(line)).join('\n').trim())
    .filter((part) => part && !/^\d+\. |^Postuler avec douzCv|^À valider par vous|^Candidatures prévues/.test(part))
  // Anciens rapports (avant le 28/12/2026) : les sites en panne étaient nommés, « Sites qui n'ont pas répondu : A, B. »
  const down = parts.find((part) => /^Sites qui n|^\d+ sites? sans réponse/.test(part))
  const failed = !down ? 0 : Number(down.match(/^\d+/)?.[0]) || down.split(', ').length
  const notes = parts.filter((part) => part !== down)
  const read = Number(notes.join(' ').match(/(\d+) sites?\b/)?.[1] ?? 0)
  return { read, sites: read + failed, notes }
}

/**
 * Ce qui empêche l'envoi automatique de démarrer ou de tourner : 'gmail', 'cv', 'refused' (Gmail connecté mais refus d'envoyer), ou ''.
 * Mêmes conditions que le serveur à 7 h. `isCvReady` : CV choisi rempli à 100 % (undefined tant qu'il n'est pas lu).
 */
export const blockedBy = ({ apply_failures: failures }, { isGmailReady, isCvReady }) => (
  !isGmailReady ? 'gmail' : isCvReady === false ? 'cv' : failures >= 2 ? 'refused' : ''
)

/** Les réglages à l'écran lancent-ils un autre envoi que celui qui tourne ? Un seul marche à la fois : l'ancien doit s'arrêter d'abord. */
export const replacesRunning = (settings, form) => Boolean(settings.enabled)
  && ['cv_id', 'country', 'city', 'apply_mode'].some((field) => (settings[field] || '').trim() !== (form[field] || '').trim())

const HOUR = 3600000
const TEN_PAST = HOUR / 6
const dayOf = (time) => new Date(time).toISOString().slice(0, 10)

/**
 * La journée de l'envoi automatique : `gone`, ce qui est parti aujourd'hui, et `planned`, ce qui va partir ({ …, at }).
 * Mêmes règles que envoi_claim (base) : un passage par heure de 7 h 10 à 17 h 10 UTC (8 h 10 à 18 h 10 à Douala), 55 minutes
 * entre deux messages, `apply_max` par jour, la meilleure note d'abord, et rien qui attende depuis plus de 2 jours.
 */
export function sendingDay(sends, { apply_mode: mode, apply_max: max }, now = Date.now()) {
  const mine = sends.filter((send) => send.mode === mode)
  const started = mine.filter((send) => send.sent_at).map((send) => ({ ...send, at: Date.parse(send.sent_at) })).sort((a, b) => a.at - b.at)
  const gone = started.filter(({ at }) => dayOf(at) === dayOf(now))
  const waiting = mine.filter((send) => send.status === 'queued').sort((a, b) => b.score - a.score || Date.parse(a.created_at) - Date.parse(b.created_at))
  const perDay = { [dayOf(now)]: gone.length }
  const planned = []
  let last = started.at(-1)?.at ?? 0
  for (let at = Math.floor((now - TEN_PAST) / HOUR) * HOUR + HOUR + TEN_PAST; at < now + 48 * HOUR; at += HOUR) {
    const hour = new Date(at).getUTCHours()
    if (hour < 7 || hour > 17 || (perDay[dayOf(at)] || 0) >= max || at - last < 55 * 60000) continue
    const next = waiting.findIndex((send) => at - Date.parse(send.created_at) < 48 * HOUR)
    if (next < 0) break
    planned.push({ ...waiting.splice(next, 1)[0], at })
    perDay[dayOf(at)] = (perDay[dayOf(at)] || 0) + 1
    last = at
  }
  return { gone, planned }
}

// Recherche possible en dehors du passage de 7 h : de 7 h à 18 h à Douala. Plus tard, aucun message ne partirait avant le lendemain.
export const isSearchTime = (now = new Date()) => now.getUTCHours() >= 6 && now.getUTCHours() < 17
export const isMorning = (now = new Date()) => now.getUTCHours() < 11

// Titres des rapports de pause (PAUSES, server/models/matin.model.js) → ce qui manquait à 7 h.
const MISSING = {
  'En pause : connectez votre Gmail': 'votre Gmail n’était pas connecté',
  'En pause : votre CV n’est pas terminé': 'votre CV n’était pas rempli à 100 %',
  'En pause : choisissez un CV': 'le CV choisi n’existait plus'
}
/** Ce qui a empêché la recherche de ce rapport, ou '' si elle a eu lieu. */
export const missedBecause = ({ title = '' }) => MISSING[title] || ''

/** Titre d'un rapport à l'écran, sans « Ce matin : ». */
export const reportTitle = ({ title }) => title.replace(/^(?:Ce matin|Aujourd’hui) : (.)/, (_, first) => first.toUpperCase())

// Offres trouvées à 7 h, mais envois en pause : 48 h sans visite, ou CV modifié (applyPause, sur le serveur).
const wasPaused = ({ body = '' }) => body.includes('Candidatures automatiques en pause')

/** Faut-il chercher tout de suite ? Oui si la recherche d'aujourd'hui a manqué, si les envois étaient en pause, ou si elle n'est pas finie. `report` : celui d'aujourd'hui, même en cours. */
export const needsSearch = (report, now = new Date()) => isSearchTime(now) && (!report || report.status === 'running' || Boolean(missedBecause(report)) || wasPaused(report))

/** Pourquoi aucun message ne part aujourd'hui, en une phrase ('' tant que la recherche du jour n'a pas eu lieu). */
export function whyNoSend(report) {
  if (!report) return ''
  const missing = missedBecause(report)
  if (missing) return `À 7 h, ${missing} : douzCv n’a pas pu chercher.`
  if (wasPaused(report)) return 'À 7 h, vos envois étaient en pause.'
  const { offers = [] } = report
  if (!offers.length) return 'Aucune nouvelle offre pour votre métier aujourd’hui.'
  if (!offers.every(({ plan }) => plan === 'mail')) return 'douzCv n’a trouvé aucune offre à laquelle il peut répondre seul aujourd’hui.'
  return offers.length > 1 ? `${offers.length} offres pour vous, mais aucune ne donne l’e-mail du recruteur. Postulez vous-même : douzCv prépare tout.` : 'Une offre pour vous, mais sans l’e-mail du recruteur. Postulez vous-même : douzCv prépare tout.'
}

/** Le rapport part à 7 h, heure de Douala. */
export const nextMorning = () => ((new Date().getUTCHours() + 1) % 24 < 7 ? 'ce matin' : 'demain matin')

// Les envois s'arrêtent après 48 h sans visite (applyPause sur le serveur, envoi_claim dans la base).
// Heure annoncée : 47 h, car la visite n'est notée qu'une fois par heure (NotificationBell).
const returnFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric' })
export const returnBefore = () => {
  const limit = new Date(Date.now() + 47 * HOUR)
  if (!limit.getHours()) limit.setHours(-1) // « 23 h » la veille : « 0 h » prête à confusion
  return returnFormat.format(limit)
}
