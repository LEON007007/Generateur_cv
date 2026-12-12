import { getSessionToken } from './geminiController'

// Appels du panneau Administration (projet Vercel séparé) : le serveur vérifie lui-même que le compte est administrateur.
async function request(url, init = {}) {
  const token = await getSessionToken()
  if (!token) throw new Error('Connectez-vous pour accéder à l’administration.')
  const response = await fetch(url, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init.headers }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data.error || `Erreur ${response.status}`), { status: response.status })
  return data
}

/** { total, users } : inscrits, 100 par page, triés selon sort (clé de SORTS, models/adminFilters). */
export function listAdminUsers({ offset = 0, query = '', sort = 'activity' } = {}) {
  const params = new URLSearchParams({ offset: String(offset), sort })
  if (query.trim()) params.set('query', query.trim())
  return request(`/api/admin/users?${params}`)
}

/** action : 'ban' | 'unban' | 'delete'. Renvoie l'utilisateur mis à jour (sauf après suppression). */
export async function adminAction(action, userId) {
  return (await request('/api/admin/users', { method: 'POST', body: JSON.stringify({ action, userId }) })).user
}

/** view : 'overview' | 'user' | 'templates' | 'applications' | 'offers' (+ id pour 'user'). */
export function getAdminData(view, params = {}) {
  return request(`/api/admin/data?${new URLSearchParams({ view, ...params })}`)
}

/** { action: 'template', templateId, hidden, position, title, badge } ou { action: 'deleteOffer', offerId }. */
export function adminDataAction(body) {
  return request('/api/admin/data', { method: 'POST', body: JSON.stringify(body) })
}
