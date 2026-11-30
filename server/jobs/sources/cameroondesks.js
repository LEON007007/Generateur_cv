/**
 * CameroonDesks (cameroondesks.com, Blogger) — robots.txt : flux autorisés,
 * seules les pages /search? sont interdites (vérifié le 30/11/2026).
 * Le flux RSS contient le texte complet et la vraie date de publication.
 * Il mélange offres, concours, bourses et articles : on ne garde que les offres.
 */
import * as cheerio from 'cheerio'
import { politeFetchText } from '../http.js'
import { htmlToText, decodeEntities, detectCity, normalizeForMatch } from '../text.js'
import { toIsoDate } from '../dates.js'

const FEED_URL = 'https://www.cameroondesks.com/feeds/posts/default'
export const SOURCE_ID = 'cameroondesks'
export const SOURCE_LABEL = 'CameroonDesks'

const JOB_CATEGORIES = new Set(['jobs', 'job', 'emploi', 'emplois', 'recrutement', 'recrutements', 'stage', 'stages', 'offres'])
const NON_JOB_CATEGORIES = new Set(['concours', 'bourses', 'bourse', 'blog', 'doctorat', 'master', 'immigration'])

function isJobPost(categories, title) {
  const normalized = categories.map(normalizeForMatch)
  if (normalized.some((category) => JOB_CATEGORIES.has(category))) return true
  if (normalized.some((category) => NON_JOB_CATEGORIES.has(category))) return false
  return /\b(recrute|recrutement|offre d emploi|stage)\b/.test(normalizeForMatch(title))
}

/** « Advans Cameroun recrute : … » ou « Recrutement à l'OMS au Cameroun : … » → entreprise. */
function companyFromTitle(title) {
  let match = title.match(/^(.{2,80}?)\s+recrute\b/i)
  if (match) return match[1].trim()
  match = title.match(/^Recrutement\s+(?:à\s+la\s+|à\s+l['’]|à\s+|chez\s+|au\s+|de\s+la\s+|du\s+|de\s+l['’])?(.{2,80}?)(?=\s*[:(–—-]|\s+(?:au\s+Cameroun|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|\d{4})\b|$)/i)
  return match ? match[1].trim() : ''
}

function contractFromText(text) {
  const normalized = normalizeForMatch(text)
  if (/\bstages?\b|\bstagiaires?\b/.test(normalized)) return 'STAGE'
  if (/\bcdd\b/.test(normalized)) return 'CDD'
  if (/\bcdi\b/.test(normalized)) return 'CDI'
  if (/\bfreelance\b|\bconsultant\b/.test(normalized)) return 'FREELANCE'
  return ''
}

/**
 * @param {{ maxDays?: number }} [options]
 */
export async function listOffers({ maxDays = 21, maxPages = 4 } = {}) {
  const since = new Date(Date.now() - maxDays * 86400000).toISOString()
  const offers = []

  // Le flux contient le texte complet des articles : on le lit par pages de 50 (≈ 1 Mo chacune).
  for (let page = 0; page < maxPages; page += 1) {
    const url = `${FEED_URL}?alt=rss&orderby=published&max-results=${PAGE_SIZE}&start-index=${page * PAGE_SIZE + 1}&published-min=${encodeURIComponent(since)}`
    const xml = await politeFetchText(url, { accept: 'application/rss+xml,application/xml,text/xml', timeoutMs: 25000 })
    const pageOffers = parseFeedPage(xml)
    offers.push(...pageOffers.offers)
    if (pageOffers.itemCount < PAGE_SIZE) break
  }

  return offers
}

const PAGE_SIZE = 50

function parseFeedPage(xml) {
  const $ = cheerio.load(xml, { xmlMode: true })
  const offers = []
  const items = $('item')
  items.each((_, element) => {
    const item = $(element)
    const title = decodeEntities(item.find('title').first().text())
    const categories = item.find('category').map((__, category) => $(category).text().trim()).get()
    const publishedAt = toIsoDate(item.find('pubDate').first().text())
    const sourceUrl = item.find('link').first().text().trim()
    if (!title || !sourceUrl || !publishedAt || !isJobPost(categories, title)) return

    const descriptionHtml = item.find('description').first().text()
    // Retire les encarts promotionnels du site (ex. son propre service de rédaction de CV
    // joignable sur WhatsApp), pour ne pas les prendre pour le contact du recruteur.
    const descriptionText = htmlToText(descriptionHtml)
      .split('\n')
      .filter((line) => !/cameroon\s?desks?/i.test(line))
      .join('\n')
    const categoryCity = detectCity(categories.join(' '))

    offers.push({
      source: SOURCE_ID,
      sourceLabel: SOURCE_LABEL,
      sourceUrl,
      title,
      company: companyFromTitle(title),
      city: categoryCity || detectCity(title, descriptionText.slice(0, 1500)),
      country: 'Cameroun',
      contractType: contractFromText(`${title} ${categories.join(' ')}`),
      publishedAt,
      descriptionText,
      descriptionHtml,
      needsDetail: false
    })
  })

  return { offers, itemCount: items.length }
}
