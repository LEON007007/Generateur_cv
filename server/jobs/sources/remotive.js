/**
 * Remotive (remotive.com) — API publique d'offres en télétravail.
 * Leurs conditions demandent peu d'appels : la collecte ne l'interroge que 4 fois par jour
 * (voir collect.js) et chaque offre renvoie vers Remotive.
 */
import { politeFetchText } from '../http.js'
import { htmlToText } from '../text.js'
import { toIsoDate } from '../dates.js'

export const SOURCE_ID = 'remotive'
export const SOURCE_LABEL = 'Remotive (télétravail)'

export async function listOffers({ query = '' } = {}) {
  const search = query.trim() ? `search=${encodeURIComponent(query.trim())}&` : ''
  const body = await politeFetchText(`https://remotive.com/api/remote-jobs?${search}limit=50`, {
    accept: 'application/json',
    timeoutMs: 10000
  })
  const data = JSON.parse(body)

  return (data.jobs || [])
    .map((job) => ({
      source: SOURCE_ID,
      sourceLabel: SOURCE_LABEL,
      sourceUrl: job.url,
      title: job.title || '',
      company: job.company_name || '',
      city: 'Télétravail',
      country: 'International',
      contractType: (job.job_type || '').replace(/_/g, ' ').toUpperCase(),
      publishedAt: toIsoDate(job.publication_date),
      descriptionText: htmlToText(job.description || '').slice(0, 4000),
      descriptionHtml: '',
      needsDetail: false
    }))
    .filter((offer) => offer.sourceUrl && offer.title && offer.publishedAt)
}
