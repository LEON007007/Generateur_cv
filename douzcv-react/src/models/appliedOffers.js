/**
 * Offres déjà candidatées, à la main ou automatiquement : Map adresse de l'offre → { state, date, auto }.
 * state : 'sent' (candidature partie) ou 'queued' (prévue aujourd'hui). Les envois d'essai ne comptent pas.
 */
export function appliedOffers({ applications = [], sends = [] }) {
  const offers = new Map()
  for (const { url, status, appliedAt, createdAt } of applications) {
    if (url && status !== 'interested') offers.set(url, { state: 'sent', date: appliedAt || createdAt, auto: false })
  }
  for (const { url, status, mode, sent_at: date } of sends) {
    if (mode !== 'live') continue
    if (status === 'sent') offers.set(url, { state: 'sent', date, auto: true })
    else if ((status === 'queued' || status === 'sending') && !offers.has(url)) offers.set(url, { state: 'queued', date: null, auto: true })
  }
  return offers
}
