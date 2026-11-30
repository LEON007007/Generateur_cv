/**
 * Service client pour la recherche d'offres et les exports/imports du tableur
 */

/** Périodes proposées par l'API (dates de publication réelles). */
export const JOB_PERIODS = [
  { id: '24h', label: '24 h', long: 'dernières 24 heures' },
  { id: '7d', label: '7 j', long: '7 derniers jours' },
  { id: '21d', label: '21 j', long: '21 derniers jours' }
]

/**
 * @returns {Promise<{ jobs: object[], counts: Record<string, number>, period: string, origin: string, updatedAt: string }>}
 */
export async function fetchJobOffers({ query = '', city = '', period = '7d', source = 'all', signal } = {}) {
  const params = new URLSearchParams()
  if (query) params.set('query', query.trim())
  if (city && city !== 'all' && city !== 'toutes') params.set('city', city.trim())
  if (period) params.set('period', period)
  if (source && source !== 'all') params.set('source', source)

  const url = `/api/jobs?${params.toString()}`

  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
    signal
  })

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.error || `Erreur lors de la recherche (${response.status})`)
  }

  const data = await response.json()
  return {
    jobs: data.jobs || [],
    counts: data.counts || {},
    period: data.period || period,
    origin: data.origin || '',
    updatedAt: data.updatedAt || ''
  }
}

/** « Il y a 3 h », « Il y a 2 j », « Aujourd'hui » selon l'âge de l'offre. */
export function formatJobAge(job) {
  if (job.hoursAgo != null && job.hoursAgo < 24) {
    return job.hoursAgo < 1 ? 'À l’instant' : `Il y a ${job.hoursAgo} h`
  }
  if (job.daysAgo != null) return job.daysAgo === 0 ? 'Aujourd’hui' : `Il y a ${job.daysAgo} j`
  return ''
}

/**
 * Exporte une liste d'offres en fichier CSV compatible Excel (avec BOM UTF-8 et séparateur point-virgule)
 */
export function exportJobsToCSV(jobs = [], filename = 'candidatures_offres_30j.csv') {
  if (!jobs || !jobs.length) {
    throw new Error('Aucune offre à exporter.')
  }

  const headers = ['Date', 'Intitule du poste', 'Entreprise', 'Ville', 'Contrat', 'Source', 'Lien', 'Description']

  const escapeCSV = (value) => {
    if (value == null) return '""'
    const str = String(value).replace(/"/g, '""').replace(/\r?\n/g, ' ')
    return `"${str}"`
  }

  const rows = jobs.map((job) => [
    escapeCSV(job.publishedAt || ''),
    escapeCSV(job.title || ''),
    escapeCSV(job.company || ''),
    escapeCSV(job.city || ''),
    escapeCSV(job.contractType || 'CDI'),
    escapeCSV(job.source || 'Portail'),
    escapeCSV(job.url || ''),
    escapeCSV(job.description || '')
  ].join(';'))

  // \uFEFF garantit le bon encodage des accents dans Microsoft Excel
  const csvContent = '\uFEFF' + [headers.map(escapeCSV).join(';'), ...rows].join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Analyse un texte CSV ou JSON téléversé par l'utilisateur
 */
export function parseJobsFromFileContent(content = '', fileType = 'csv') {
  if (!content.trim()) return []

  if (fileType === 'json' || content.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(content)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      throw new Error('Format JSON invalide.')
    }
  }

  // Parse CSV
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lines.length < 2) return []

  const separator = lines[0].includes(';') ? ';' : ','
  const cleanField = (f) => f.replace(/^["']|["']$/g, '').replace(/""/g, '"').trim()

  const jobs = []
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(separator).map(cleanField)
    if (parts.length >= 2 && parts[1]) {
      jobs.push({
        id: `import_${Date.now()}_${i}`,
        publishedAt: parts[0] || new Date().toISOString().slice(0, 10),
        title: parts[1] || 'Offre importée',
        company: parts[2] || 'Entreprise',
        city: parts[3] || 'Cameroun',
        contractType: parts[4] || 'CDI',
        source: parts[5] || 'Fichier importé',
        url: parts[6] || '',
        description: parts[7] || '',
        daysAgo: 0
      })
    }
  }

  return jobs
}
