import { getSessionToken } from './geminiController'

// Le serveur répond en 30 s au plus ; au-delà, c'est la connexion qui ne suit pas.
const TIMEOUT_MS = 60000

/** Offres réelles via l'API du serveur (/api/jobs), réservée aux comptes connectés. `saved` : celles déjà gardées, sans leur texte, tout de suite. */
export async function fetchJobOffers({ query = '', days = 7, saved = false, signal = AbortSignal.timeout?.(TIMEOUT_MS) } = {}) {
  const params = new URLSearchParams({ days: String(days) })
  if (query.trim()) params.set('query', query.trim())
  if (saved) params.set('saved', '1')

  const token = await getSessionToken()
  const headers = { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  const response = await fetch(`/api/jobs?${params.toString()}`, { headers, signal })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Erreur lors de la recherche (${response.status})`)
  return data.jobs || []
}
