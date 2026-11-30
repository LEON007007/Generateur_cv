/**
 * Collecte des offres : interroge les sources, complète les annonces tronquées,
 * extrait les moyens de candidature, normalise et dédoublonne.
 *
 * Deux modes :
 * - 'robot' : collecte complète (tâche planifiée) — pages détaillées, toutes les pages des flux.
 * - 'live'  : collecte rapide pour l'API quand Supabase n'est pas configuré.
 */
import * as jobInfoCamer from './sources/jobinfocamer.js'
import * as cameroonDesks from './sources/cameroondesks.js'
import * as remotive from './sources/remotive.js'
import { extractApplication } from './extract.js'
import { normalizeForMatch, shortHash } from './text.js'
import { extractWithGemini } from './aiExtract.js'

export const MAX_DAYS = 21
const MAX_DETAIL_PAGES_PER_RUN = 15
const MAX_AI_EXTRACTIONS_PER_RUN = 8
// Remotive demande peu d'appels : le robot horaire ne l'interroge que toutes les 6 heures.
const REMOTIVE_EVERY_HOURS = 6

const SOURCE_PRIORITY = [jobInfoCamer.SOURCE_ID, cameroonDesks.SOURCE_ID, remotive.SOURCE_ID]

const offerId = (offer) => `${offer.source}:${offer.sourceKey || shortHash(offer.sourceUrl)}`
const fingerprintOf = (offer) => shortHash([offer.title, offer.company, offer.city].map(normalizeForMatch).join('|'))

function toRecord(offer) {
  const application = extractApplication(offer)
  return {
    id: offerId(offer),
    source: offer.source,
    sourceLabel: offer.sourceLabel,
    sourceUrl: offer.sourceUrl,
    title: offer.title,
    company: offer.company || '',
    city: offer.city || '',
    country: offer.country || '',
    contractType: offer.contractType || '',
    description: (offer.descriptionText || '').slice(0, 6000),
    publishedAt: offer.publishedAt,
    deadline: application.deadline,
    applyEmail: application.applyEmail,
    applyPhone: application.applyPhone,
    applyWhatsapp: application.applyWhatsapp,
    applyUrl: application.applyUrl,
    applyChannel: application.applyChannel,
    fingerprint: fingerprintOf(offer)
  }
}

// Un contact qui revient dans au moins 5 offres d'une même source est celui du site (publicité,
// pied de page), pas celui d'un recruteur : on l'efface de ces offres.
const PLATFORM_CONTACT_MIN_REPEATS = 5

export function dropPlatformContacts(records) {
  const counts = new Map()
  const keyOf = (record, value) => `${record.source}|${value}`
  for (const record of records) {
    for (const value of new Set([record.applyEmail, record.applyPhone].filter(Boolean))) {
      counts.set(keyOf(record, value), (counts.get(keyOf(record, value)) || 0) + 1)
    }
  }
  const isPlatform = (record, value) => value && counts.get(keyOf(record, value)) >= PLATFORM_CONTACT_MIN_REPEATS

  return records.map((record) => {
    const dropEmail = isPlatform(record, record.applyEmail)
    const dropPhone = isPlatform(record, record.applyPhone)
    if (!dropEmail && !dropPhone) return record
    const applyEmail = dropEmail ? null : record.applyEmail
    const applyPhone = dropPhone ? null : record.applyPhone
    const applyWhatsapp = dropPhone ? false : record.applyWhatsapp
    return { ...record, applyEmail, applyPhone, applyWhatsapp, applyChannel: applyEmail ? 'email' : applyWhatsapp ? 'whatsapp' : 'site' }
  })
}

/**
 * @param {{ mode?: 'robot'|'live', maxDays?: number, knownIds?: (ids: string[]) => Promise<Set<string>>, now?: Date }} [options]
 * @returns {Promise<{ offers: object[], report: object[] }>}
 */
export async function collectOffers({ mode = 'robot', maxDays = MAX_DAYS, knownIds, now = new Date() } = {}) {
  const isRobot = mode === 'robot'
  const includeRemotive = !isRobot || now.getUTCHours() % REMOTIVE_EVERY_HOURS === 0 || process.env.JOBS_FORCE_REMOTIVE === '1'

  const tasks = [
    { id: jobInfoCamer.SOURCE_ID, run: () => jobInfoCamer.listOffers() },
    { id: cameroonDesks.SOURCE_ID, run: () => cameroonDesks.listOffers({ maxDays, maxPages: isRobot ? 4 : 1 }) },
    ...(includeRemotive ? [{ id: remotive.SOURCE_ID, run: () => remotive.listOffers() }] : [])
  ]

  const settled = await Promise.allSettled(tasks.map((task) => task.run()))
  const report = []
  let rawOffers = []
  settled.forEach((result, index) => {
    const id = tasks[index].id
    if (result.status === 'fulfilled') {
      report.push({ source: id, ok: true, count: result.value.length })
      rawOffers.push(...result.value)
    } else {
      report.push({ source: id, ok: false, error: result.reason?.message || String(result.reason) })
    }
  })

  const since = now.getTime() - maxDays * 86400000
  rawOffers = rawOffers.filter((offer) => offer.publishedAt && new Date(offer.publishedAt).getTime() >= since)

  // Robot : ouvre la page des annonces tronquées, seulement pour les offres pas encore en base.
  if (isRobot) {
    const truncated = rawOffers.filter((offer) => offer.needsDetail && offer.source === jobInfoCamer.SOURCE_ID)
    const alreadyStored = knownIds ? await knownIds(truncated.map(offerId)).catch(() => new Set()) : new Set()
    let opened = 0
    for (const [index, offer] of rawOffers.entries()) {
      if (!offer.needsDetail || offer.source !== jobInfoCamer.SOURCE_ID) continue
      if (alreadyStored.has(offerId(offer)) || opened >= MAX_DETAIL_PAGES_PER_RUN) continue
      opened += 1
      rawOffers[index] = await jobInfoCamer.enrichOffer(offer).catch(() => offer)
    }
    report.push({ source: 'pages-detail', ok: true, count: opened })
  }

  // Dédoublonnage : une même offre publiée sur plusieurs sites n'apparaît qu'une fois.
  const byFingerprint = new Map()
  const records = dropPlatformContacts(rawOffers.map(toRecord))
    .sort((a, b) => SOURCE_PRIORITY.indexOf(a.source) - SOURCE_PRIORITY.indexOf(b.source))
  for (const record of records) {
    const existing = byFingerprint.get(record.fingerprint)
    if (!existing) {
      byFingerprint.set(record.fingerprint, record)
    } else if (!existing.applyEmail && record.applyEmail) {
      byFingerprint.set(record.fingerprint, { ...existing, applyEmail: record.applyEmail, applyChannel: 'email' })
    }
  }
  let offers = [...byFingerprint.values()]

  // IA en secours (robot uniquement) : annonces qui parlent de candidature sans contact détecté.
  if (isRobot && process.env.GEMINI_API_KEY) {
    let used = 0
    for (const [index, offer] of offers.entries()) {
      if (used >= MAX_AI_EXTRACTIONS_PER_RUN) break
      if (offer.applyChannel !== 'site' || offer.applyUrl || offer.description.length < 300) continue
      if (!/postul|candidat|envoy|dossier|cv\b/i.test(offer.description)) continue
      used += 1
      const ai = await extractWithGemini(offer).catch(() => null)
      if (ai) offers[index] = { ...offer, ...ai }
    }
    report.push({ source: 'ia-extraction', ok: true, count: used })
  }

  offers.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
  return { offers, report }
}
