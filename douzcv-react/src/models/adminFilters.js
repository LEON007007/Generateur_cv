// Filtres de la page Administration, appliqués aux inscrits déjà chargés.
const DAY = 86400000

export const STATUS_FILTERS = [
  { id: 'all', label: 'Tous' },
  { id: 'active', label: 'Actifs (7 j)' },
  { id: 'push', label: 'Notifications acceptées' },
  { id: 'banned', label: 'Bloqués' },
  { id: 'admin', label: 'Admins' }
]

export const PERIOD_FILTERS = [
  { id: 'any', label: 'Toutes les dates' },
  { id: 'today', label: 'Connectés aujourd’hui' },
  { id: '7d', label: 'Connectés ces 7 jours' },
  { id: '30d', label: 'Connectés ces 30 jours' },
  { id: 'idle', label: 'Absents depuis 30 jours' },
  { id: 'never', label: 'Jamais connectés' }
]

// L'ordre est fait par Clerk (côté serveur) : ces clés sont celles qu'accepte /api/admin/users.
export const SORTS = [
  { id: 'activity', label: 'Activité la plus récente' },
  { id: 'signin', label: 'Connexion la plus récente' },
  { id: 'newest', label: 'Inscription la plus récente' },
  { id: 'oldest', label: 'Inscription la plus ancienne' },
  { id: 'name', label: 'Nom (A → Z)' }
]

const startOfDay = (now) => new Date(new Date(now).setHours(0, 0, 0, 0)).getTime()

function matchesStatus(user, status, now) {
  if (status === 'active') return !user.banned && Boolean(user.lastActiveAt) && now - user.lastActiveAt <= 7 * DAY
  if (status === 'push') return Boolean(user.devices?.length)
  if (status === 'banned') return user.banned
  if (status === 'admin') return user.isAdmin
  return true
}

function matchesPeriod(user, period, now) {
  const at = user.lastSignInAt
  if (period === 'today') return Boolean(at) && at >= startOfDay(now)
  if (period === '7d') return Boolean(at) && now - at <= 7 * DAY
  if (period === '30d') return Boolean(at) && now - at <= 30 * DAY
  if (period === 'idle') return Boolean(at) && now - at > 30 * DAY
  if (period === 'never') return !at
  return true
}

export function filterAdminUsers(users, { status = 'all', period = 'any', now = Date.now() } = {}) {
  return users.filter((user) => matchesStatus(user, status, now) && matchesPeriod(user, period, now))
}

/** Nombre d'inscrits (chargés) par onglet de statut. */
export function countByStatus(users, now = Date.now()) {
  return Object.fromEntries(STATUS_FILTERS.map(({ id }) => [id, users.filter((user) => matchesStatus(user, id, now)).length]))
}

/** Pastille d'activité : 'hot' (< 24 h), 'warm' (< 7 j), 'cold' (plus ancien ou jamais). */
export function activityLevel(lastActiveAt, now = Date.now()) {
  if (!lastActiveAt) return 'cold'
  if (now - lastActiveAt < DAY) return 'hot'
  return now - lastActiveAt < 7 * DAY ? 'warm' : 'cold'
}

/** Signalements regroupés par compte signalé : comptes encore actifs d'abord, puis les plus signalés. */
export function groupReports(reports, users) {
  const groups = new Map()
  for (const report of reports) {
    const id = report.reported_id
    if (!groups.has(id)) groups.set(id, { id, user: users.get(id), reports: [] })
    groups.get(id).reports.push(report)
  }
  const settled = ({ user }) => Number(!user || Boolean(user.banned))
  return [...groups.values()].sort((a, b) => settled(a) - settled(b) || b.reports.length - a.reports.length)
}
