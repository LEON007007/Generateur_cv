/**
 * Recherche d'offres d'emploi pour l'API /api/jobs.
 *
 * Source des données :
 * - Supabase (table job_offers, remplie toutes les heures par scripts/collect-jobs.mjs) si configuré ;
 * - sinon collecte en direct (rapide, mise en cache 30 min), pour le développement local.
 *
 * Périodes proposées : 24 h, 7 jours, 21 jours (dates de publication réelles).
 */
import { collectOffers, MAX_DAYS } from '../jobs/collect.js'
import { isStoreReadable, fetchRecentOffers } from '../jobs/store.js'
import { normalizeForMatch } from '../jobs/text.js'

export const PERIODS = { '24h': 1, '7d': 7, '21d': 21 }
export const DEFAULT_PERIOD = '7d'

const STORE_CACHE_MS = 5 * 60 * 1000
const LIVE_CACHE_MS = 30 * 60 * 1000

let cached = { at: 0, origin: '', offers: [] }
let inFlight = null

/** Période demandée : `period` ('24h' | '7d' | '21d') ou, pour compatibilité, `days`. */
export function resolvePeriod({ period, days } = {}) {
  if (PERIODS[period]) return period
  const numericDays = Number(days)
  if (numericDays > 0) return numericDays <= 1 ? '24h' : numericDays <= 7 ? '7d' : '21d'
  return DEFAULT_PERIOD
}

async function loadOffers() {
  const origin = isStoreReadable() ? 'database' : 'live'
  const ttl = origin === 'database' ? STORE_CACHE_MS : LIVE_CACHE_MS
  if (cached.origin === origin && Date.now() - cached.at < ttl) return cached

  if (!inFlight) {
    inFlight = (async () => {
      const offers = origin === 'database'
        ? await fetchRecentOffers(MAX_DAYS)
        : (await collectOffers({ mode: 'live', maxDays: MAX_DAYS })).offers
      cached = { at: Date.now(), origin, offers }
      return cached
    })().finally(() => { inFlight = null })
  }
  return inFlight
}

const ageInHours = (publishedAt, now) => Math.max(0, (now - new Date(publishedAt).getTime()) / 3600000)

function matchesQuery(offer, normalizedQuery) {
  if (!normalizedQuery) return true
  const haystack = normalizeForMatch(`${offer.title} ${offer.company} ${offer.city} ${offer.contractType} ${offer.description}`)
  return normalizedQuery.split(' ').every((word) => haystack.includes(word))
}

function matchesCity(offer, normalizedCity) {
  if (!normalizedCity || ['all', 'toutes', 'tous'].includes(normalizedCity)) return true
  if (normalizedCity === 'cameroun') return offer.country === 'Cameroun'
  if (normalizedCity === 'remote' || normalizedCity.startsWith('tele')) return offer.country === 'International' || /t[ée]l[ée]travail/i.test(offer.city)
  return normalizeForMatch(`${offer.city} ${offer.description.slice(0, 600)}`).includes(normalizedCity)
}

/** Forme renvoyée au navigateur (compatible avec l'ancien tableur : daysAgo, url, source…). */
function toApiJob(offer, now) {
  const hoursAgo = ageInHours(offer.publishedAt, now)
  return {
    id: offer.id,
    title: offer.title,
    company: offer.company,
    city: offer.city,
    country: offer.country,
    contractType: offer.contractType,
    publishedAt: offer.publishedAt,
    hoursAgo: Math.floor(hoursAgo),
    daysAgo: Math.floor(hoursAgo / 24),
    url: offer.sourceUrl,
    description: offer.description,
    source: offer.sourceLabel || offer.source,
    sourceId: offer.source,
    deadline: offer.deadline,
    applyEmail: offer.applyEmail,
    applyPhone: offer.applyPhone,
    applyWhatsapp: offer.applyWhatsapp,
    applyUrl: offer.applyUrl,
    applyChannel: offer.applyChannel
  }
}

/**
 * @param {{ period?: string, days?: number, query?: string, city?: string, source?: string }} params
 */
export async function searchJobOffers({ period, days, query = '', city = '', source = 'all' } = {}) {
  const selectedPeriod = resolvePeriod({ period, days })
  const { offers, origin, at } = await loadOffers()
  const now = Date.now()
  const normalizedQuery = normalizeForMatch(query)
  const normalizedCity = normalizeForMatch(city)

  const filtered = offers.filter((offer) =>
    (source === 'all' || !source || offer.source === source) &&
    matchesCity(offer, normalizedCity) &&
    matchesQuery(offer, normalizedQuery)
  )

  const counts = Object.fromEntries(
    Object.entries(PERIODS).map(([key, maxDays]) => [key, filtered.filter((offer) => ageInHours(offer.publishedAt, now) <= maxDays * 24).length])
  )

  const jobs = filtered
    .filter((offer) => ageInHours(offer.publishedAt, now) <= PERIODS[selectedPeriod] * 24)
    .map((offer) => toApiJob(offer, now))

  return { jobs, counts, period: selectedPeriod, origin, updatedAt: new Date(at).toISOString() }
}
