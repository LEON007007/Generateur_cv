// Étapes du suivi d'une candidature (mêmes valeurs que l'enum Supabase `application_status`).
export const APPLICATION_STATUSES = [
  { id: 'interested', label: 'À postuler', accent: '#34495c' },
  { id: 'applied', label: 'Candidature envoyée', accent: '#0e8fb3' },
  { id: 'interview', label: 'Entretien', accent: '#7c3aed' },
  { id: 'offer', label: 'Offre reçue', accent: '#15803d' },
  { id: 'rejected', label: 'Sans suite', accent: '#8b5963' }
]

export const statusLabel = (id) => APPLICATION_STATUSES.find((status) => status.id === id)?.label || id

/** "Aujourd'hui", "Hier", "Il y a 3 j" ou date lisible. */
export function relativeDay(isoDate) {
  if (!isoDate) return ''
  const date = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate)
  if (Number.isNaN(date.getTime())) return ''
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86400000)
  if (days <= 0) return 'Aujourd’hui'
  if (days === 1) return 'Hier'
  if (days < 30) return `Il y a ${days} j`
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
}
