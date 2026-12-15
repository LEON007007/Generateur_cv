import { getSessionToken } from './geminiController'

// Offres gardées en mémoire 5 minutes : la page s'ouvre sans nouvelle recherche.
const OFFERS_TTL_MS = 5 * 60 * 1000
const offersCache = new Map() // compte, période et mots-clés → { at, promise }

/** `fresh` : nouvelle recherche, même si une réponse récente est en mémoire. */
export function fetchJobOffers({ query = '', days = 7, fresh = false } = {}) {
  const key = JSON.stringify([window.Clerk?.user?.id, days, query.trim()])
  const known = offersCache.get(key)
  if (!fresh && known && Date.now() - known.at < OFFERS_TTL_MS) return known.promise
  const entry = { at: Date.now(), promise: requestJobOffers({ query, days }) }
  offersCache.set(key, entry)
  entry.promise.catch(() => { if (offersCache.get(key) === entry) offersCache.delete(key) })
  return entry.promise
}

/** Recherche d'offres réelles via l'API du serveur (/api/jobs), réservée aux comptes connectés. */
async function requestJobOffers({ query, days }) {
  const params = new URLSearchParams({ days: String(days) })
  if (query.trim()) params.set('query', query.trim())

  const token = await getSessionToken()
  const headers = { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  const response = await fetch(`/api/jobs?${params.toString()}`, { headers })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Erreur lors de la recherche (${response.status})`)
  return data.jobs || []
}
