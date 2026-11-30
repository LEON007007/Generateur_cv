/**
 * JobInfoCamer (jobinfocamer.com) — robots.txt : aucune interdiction (vérifié le 30/11/2026).
 * - Flux RSS « /rss/all/ » : 10 dernières offres avec date et heure exactes.
 * - Tableau « Offres d'emploi les plus récentes » de l'accueil : date du jour de publication.
 * - Page de l'offre : employeur, lieu, contrat et description complète (contacts).
 */
import * as cheerio from 'cheerio'
import { politeFetchText } from '../http.js'
import { htmlToText, decodeEntities, detectCity } from '../text.js'
import { parseFrenchDate, toIsoDate } from '../dates.js'

const BASE_URL = 'https://www.jobinfocamer.com'
export const SOURCE_ID = 'jobinfocamer'
export const SOURCE_LABEL = 'JobInfoCamer'

const jobIdFromUrl = (url = '') => (url.match(/\/job\/(\d+)\//) || [])[1] || ''
// Le site n'accepte que l'adresse complète (« /job/45058/titre-a-entreprise ») : on la garde telle quelle
// et on dédoublonne sur le numéro d'offre.
const canonicalUrl = (url = '') => url.trim()

function parseRss(xml) {
  const $ = cheerio.load(xml, { xmlMode: true })
  const offers = []
  $('item').each((_, element) => {
    const item = $(element)
    const link = item.find('link').first().text().trim()
    const rawTitle = decodeEntities(item.find('title').first().text())
    const descriptionHtml = item.find('description').first().text()
    const publishedAt = toIsoDate(item.find('dc\\:date').first().text())
    if (!link || !publishedAt) return

    // Titre du flux : « [CDI] Développeur Full Stack débutant a »
    const contractType = (rawTitle.match(/^\[([^\]]+)\]/) || [])[1] || ''
    const title = rawTitle.replace(/^\[[^\]]+\]\s*/, '').replace(/\s+a\s*$/i, '').trim()
    const descriptionText = htmlToText(descriptionHtml)
    const city = (descriptionText.match(/Lieu\s*:\s*([^\n]+)/i) || [])[1]?.trim() || ''

    offers.push({
      jobId: jobIdFromUrl(link),
      sourceUrl: canonicalUrl(link),
      title,
      company: '',
      city,
      contractType: contractType.toUpperCase(),
      publishedAt,
      descriptionText,
      descriptionHtml,
      isTruncated: /\.\.\.\s*Apply to this job/i.test(descriptionText) || /\.\.\.$/.test(descriptionText)
    })
  })
  return offers
}

function parseHomeRecentTable(html) {
  const $ = cheerio.load(html)
  const offers = []
  $('table.table-offre-recents tr').each((_, element) => {
    const row = $(element)
    const cells = row.find('td')
    const link = row.find('a[href^="/job/"]').first()
    const date = parseFrenchDate(cells.first().text())
    if (!link.length || !date) return

    const paragraph = row.find('p').first()
    const city = paragraph.text().split(/\s{2,}| {2,}/).map((part) => part.trim()).filter(Boolean).pop() || ''
    const company = paragraph.clone().children().remove().end().text().replace(/ /g, ' ').replace(city, '').trim()

    offers.push({
      jobId: jobIdFromUrl(link.attr('href')),
      sourceUrl: canonicalUrl(`${BASE_URL}${link.attr('href')}`),
      title: link.find('strong').text().trim() || link.text().trim(),
      company,
      city,
      contractType: row.find('td.text-right .label').text().trim().toUpperCase(),
      publishedAt: date.toISOString(),
      descriptionText: '',
      descriptionHtml: '',
      isTruncated: true
    })
  })
  return offers
}

/** Liste les offres récentes (sans ouvrir chaque page). */
export async function listOffers() {
  const [rss, home] = await Promise.allSettled([
    politeFetchText(`${BASE_URL}/rss/all/`, { accept: 'application/rss+xml,application/xml,text/xml' }).then(parseRss),
    politeFetchText(`${BASE_URL}/`).then(parseHomeRecentTable)
  ])

  const byJobId = new Map()
  // Le tableau de l'accueil d'abord, puis le flux RSS qui le complète (heure exacte, description).
  for (const offer of home.status === 'fulfilled' ? home.value : []) byJobId.set(offer.jobId, offer)
  for (const offer of rss.status === 'fulfilled' ? rss.value : []) {
    const existing = byJobId.get(offer.jobId)
    byJobId.set(offer.jobId, existing
      ? { ...existing, ...offer, company: existing.company || offer.company, city: offer.city || existing.city }
      : offer)
  }

  if (rss.status === 'rejected' && home.status === 'rejected') {
    throw new Error(`JobInfoCamer indisponible : ${rss.reason?.message || rss.reason}`)
  }

  return [...byJobId.values()].map((offer) => ({
    source: SOURCE_ID,
    sourceLabel: SOURCE_LABEL,
    sourceKey: offer.jobId,
    sourceUrl: offer.sourceUrl,
    title: offer.title,
    company: offer.company,
    city: offer.city || detectCity(offer.title, offer.descriptionText),
    country: 'Cameroun',
    contractType: offer.contractType,
    publishedAt: offer.publishedAt,
    descriptionText: offer.descriptionText,
    descriptionHtml: offer.descriptionHtml,
    needsDetail: offer.isTruncated || !offer.company
  }))
}

/** Ouvre la page de l'offre pour récupérer employeur, lieu, contrat et texte complet. */
export async function enrichOffer(offer) {
  const html = await politeFetchText(offer.sourceUrl)
  const $ = cheerio.load(html)

  const facts = {}
  $('.detail-job td').each((_, cell) => {
    const [label, ...rest] = $(cell).text().split(':')
    if (rest.length) facts[label.trim().toLowerCase()] = rest.join(':').trim()
  })

  const descriptionHtml = $('.job-description').html() || offer.descriptionHtml
  const postedDate = parseFrenchDate(facts['posté'] || '')
  // Le flux RSS donne l'heure exacte : on ne garde la date de la page que si elle manque.
  const publishedAt = offer.publishedAt || postedDate?.toISOString() || null

  return {
    ...offer,
    title: $('.headline h2').first().clone().children().remove().end().text().trim() || offer.title,
    company: facts['nom de l’employeur'] || facts["nom de l'employeur"] || offer.company,
    city: facts['lieu'] || offer.city,
    contractType: (facts["type d'emploi"] || offer.contractType || '').toUpperCase(),
    publishedAt,
    descriptionHtml,
    descriptionText: htmlToText(descriptionHtml),
    needsDetail: false
  }
}
