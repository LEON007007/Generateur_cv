import { getSessionToken } from './geminiController'

// Adresse de la page Administration, peu devinable (la sécurité reste la vérification côté serveur).
export const ADMIN_PATH = '/gestion-k7q2x9'

// Appels à /api/admin/users : le serveur vérifie lui-même que le compte est administrateur.
async function request(path, init = {}) {
  const token = await getSessionToken()
  if (!token) throw new Error('Connectez-vous pour accéder à l’administration.')
  const response = await fetch(`/api/admin/users${path}`, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init.headers }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data.error || `Erreur ${response.status}`), { status: response.status })
  return data
}

/** true si le compte connecté est administrateur (sert à afficher le lien dans Paramètres). */
export async function isCurrentUserAdmin() {
  return (await request('?probe=1')).isAdmin === true
}

/** { total, users } : inscrits, 100 par page, triés selon sort (clé de SORTS, models/adminFilters). */
export function listAdminUsers({ offset = 0, query = '', sort = 'activity' } = {}) {
  const params = new URLSearchParams({ offset: String(offset), sort })
  if (query.trim()) params.set('query', query.trim())
  return request(`?${params}`)
}

/** action : 'ban' | 'unban' | 'delete'. Renvoie l'utilisateur mis à jour (sauf après suppression). */
export async function adminAction(action, userId) {
  return (await request('', { method: 'POST', body: JSON.stringify({ action, userId }) })).user
}
