/** Recherche d'offres réelles via l'API du serveur (/api/jobs). */
export async function fetchJobOffers({ query = '', days = 7, signal } = {}) {
  const params = new URLSearchParams({ days: String(days) })
  if (query.trim()) params.set('query', query.trim())

  const response = await fetch(`/api/jobs?${params.toString()}`, { headers: { Accept: 'application/json' }, signal })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Erreur lors de la recherche (${response.status})`)
  return data.jobs || []
}
