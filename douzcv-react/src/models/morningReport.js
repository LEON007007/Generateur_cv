export const SEND_STATUS = {
  review: 'À valider', queued: 'Prévue', sending: 'En cours', sent: 'Envoyée', failed: 'Non envoyée', skipped: 'Écartée', unknown: 'À vérifier'
}

// `plan` d'une offre, calculé par le serveur (pickOffers) : ce que douzCv en fait.
const PLANS = {
  auto: { label: 'Nous postulons', tone: 'queued' },
  review: { label: 'À valider par vous', tone: 'review' },
  same: { label: 'Même recruteur : un seul message', tone: 'manual' },
  later: { label: 'Un prochain matin', tone: 'later' },
  done: { label: 'Recruteur déjà contacté', tone: 'later' },
  scam: { label: 'Méfiez-vous : argent demandé', tone: 'scam' },
  mail: { label: 'À vous : pas d’e-mail du recruteur', tone: 'manual' }
}

/** Étiquette d'une offre du rapport. La candidature réelle (`send`), si elle existe, l'emporte sur la prévision. */
export const offerAction = ({ plan }, send) => (send
  ? { label: `${SEND_STATUS[send.status]}${send.mode === 'test' ? ' (essai)' : ''}`, tone: send.status }
  : PLANS[plan] || { label: 'À vous de postuler', tone: 'manual' })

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

/** Les réglages à l'écran lancent-ils un autre envoi que celui qui tourne ? Un seul marche à la fois : l'ancien doit s'arrêter d'abord. */
export const replacesRunning = (settings, form) => Boolean(settings.enabled)
  && ['cv_id', 'country', 'city', 'apply_mode'].some((field) => (settings[field] || '').trim() !== (form[field] || '').trim())
