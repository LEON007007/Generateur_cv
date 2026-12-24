/**
 * Sources d'offres supplémentaires (vérifiées le 01/12/2026 et le 24/12/2026, robots.txt respectés) :
 *  - CameroonDesks (Cameroun)        : flux RSS Blogger autorisé (texte complet, vraie date)
 *  - Remotive (télétravail)          : API publique officielle
 *  - Educarriere (Côte d'Ivoire)     : liste + page de chaque offre (dates, description)
 *  - Jobberman (Nigeria, Ghana)      : liste (entreprise, ville, contrat, résumé, ancienneté)
 *  - FNE (Cameroun)                  : Fonds National de l'Emploi, service public
 *  - ONAPE (Tchad), ACPE (Congo)     : services publics de l'emploi
 *  - Africarrières                   : Cameroun, Gabon, Congo, Tchad, Centrafrique, Guinée équatoriale
 * FNE, ONAPE, ACPE, Africarrières et Educarriere sont complétés par la page de chaque offre (voir withDetails).
 * Chaque fonction renvoie des offres au format commun de jobOffer.model.js.
 */
import * as cheerio from 'cheerio'

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8'
}

const clean = (text = '') => String(text).replace(/\s+/g, ' ').trim()

export const offer = (fields) => ({
  company: '', city: 'Cameroun', country: 'Cameroun', contractType: '', description: '',
  contactEmails: [], publishedAt: null, expiresAt: null, detailsFetched: false, ...fields
})
const isoDay = (date) => (date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null)
const IGNORED_EMAILS = [/cameroondesks?/i, /educarriere/i, /jobberman/i, /remotive/i, /africarrieres/i, /@(example|domain|email)\.(com|fr)$/i, /\.(png|jpe?g|gif|webp|svg)$/i]

export function extractEmails(text = '') {
  const found = String(text).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []
  return [...new Set(found.map((email) => email.toLowerCase().replace(/\.$/, '')))]
    .filter((email) => !IGNORED_EMAILS.some((pattern) => pattern.test(email)))
    .slice(0, 3)
}

async function fetchText(url, { timeoutMs = 15000, accept = 'text/html,application/xhtml+xml' } = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { headers: { ...HEADERS, Accept: accept }, signal: controller.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await response.text()
  } finally {
    clearTimeout(timeout)
  }
}

// Texte lisible d'un fragment HTML (puces et paragraphes conservés).
export function htmlToText(html = '') {
  const $ = cheerio.load(`<div id="root">${html}</div>`)
  const root = $('#root')
  root.find('script, style, ins, iframe').remove()
  root.find('li').each((_, li) => { $(li).prepend('• ') })
  root.find('br, p, li, h1, h2, h3, h4, h5, div, tr').each((_, node) => { $(node).append('\n') })
  return root.text().split('\n').map(clean).filter(Boolean).join('\n')
}

const CAMEROON_CITIES = ['Douala', 'Yaoundé', 'Yaounde', 'Bafoussam', 'Bamenda', 'Garoua', 'Maroua', 'Ngaoundéré', 'Bertoua', 'Buea', 'Limbe', 'Kribi', 'Ebolowa', 'Kumba', 'Dschang', 'Bandjoun', 'Edéa', 'Nkongsamba']
const detectCity = (text = '') => CAMEROON_CITIES.find((city) => new RegExp(`\\b${city}\\b`, 'i').test(text))?.replace('Yaounde', 'Yaoundé') || ''

function contractFromText(text = '') {
  if (/\bstages?\b|\bstagiaires?\b|\binternship\b|\bintern\b/i.test(text)) return 'STAGE'
  if (/\bcdd\b|\bcontract\b|\btemporary\b/i.test(text)) return 'CDD'
  if (/\bcdi\b|\bfull[\s-]?time\b|\bpermanent\b/i.test(text)) return 'CDI'
  if (/\bfreelance\b|\bconsultan/i.test(text)) return 'FREELANCE'
  if (/\bpart[\s-]?time\b|\btemps partiel\b/i.test(text)) return 'TEMPS PARTIEL'
  return ''
}

// ─── CameroonDesks (flux RSS) ─────────────────────────────────────────────────

const CAMEROONDESKS_FEED = 'https://www.cameroondesks.com/feeds/posts/default'
const CD_JOB_CATEGORIES = new Set(['jobs', 'job', 'emploi', 'emplois', 'recrutement', 'recrutements', 'stage', 'stages', 'offres'])
const CD_NON_JOB_CATEGORIES = new Set(['concours', 'bourses', 'bourse', 'blog', 'doctorat', 'master', 'immigration', 'formation', 'communique', 'pub'])

function isCameroonDesksJob(categories, title) {
  const normalized = categories.map((category) => category.toLowerCase().trim())
  if (normalized.some((category) => CD_JOB_CATEGORIES.has(category))) return true
  if (normalized.some((category) => CD_NON_JOB_CATEGORIES.has(category))) return false
  return /\b(recrute|recrutement|offre d['’]emploi|stage)\b/i.test(title)
}

// « Advans Cameroun recrute : … » / « Recrutement à l'OMS : … » → entreprise
function companyFromTitle(title) {
  let match = title.match(/^(.{2,80}?)\s+recrute\b/i)
  if (match) return match[1].trim()
  match = title.match(/^Recrutement\s+(?:à\s+la\s+|à\s+l['’]|à\s+|chez\s+|au\s+|de\s+la\s+|du\s+|de\s+l['’])?(.{2,80}?)(?=\s*[:(–—-]|\s+au\s+Cameroun\b|$)/i)
  return match ? match[1].trim() : ''
}

export function parseCameroonDesksFeed(xml) {
  const $ = cheerio.load(xml, { xmlMode: true })
  const offers = []
  $('item').each((_, element) => {
    const item = $(element)
    const title = clean(item.find('title').first().text())
    const url = clean(item.find('link').first().text())
    const categories = item.find('category').map((__, category) => $(category).text()).get()
    const publishedAt = isoDay(new Date(item.find('pubDate').first().text()))
    if (!title || !url || !isCameroonDesksJob(categories, title)) return
    // Les encarts promotionnels du site ne sont pas la description de l'offre.
    const description = htmlToText(item.find('description').first().text())
      .split('\n').filter((line) => !/cameroon\s?desks?/i.test(line)).join('\n').slice(0, 5000)
    offers.push({
      id: `cameroondesks_${url.replace(/^.*\/(\d{4}\/\d{2}\/[^/.]+).*$/, '$1').replace(/\W+/g, '_')}`,
      source: 'CameroonDesks',
      url,
      title,
      company: companyFromTitle(title),
      city: detectCity(`${categories.join(' ')} ${title}`) || detectCity(description.slice(0, 1500)) || 'Cameroun',
      country: 'Cameroun',
      contractType: contractFromText(`${title} ${categories.join(' ')}`),
      description,
      contactEmails: extractEmails(description),
      publishedAt,
      expiresAt: null,
      detailsFetched: true
    })
  })
  return offers
}

export async function listCameroonDesks() {
  const since = new Date(Date.now() - 30 * 86400000).toISOString()
  const url = `${CAMEROONDESKS_FEED}?alt=rss&orderby=published&max-results=60&published-min=${encodeURIComponent(since)}`
  return parseCameroonDesksFeed(await fetchText(url, { timeoutMs: 25000, accept: 'application/rss+xml,application/xml,text/xml' }))
}

// ─── Remotive (API publique, télétravail) ─────────────────────────────────────

// Postes ouverts à des candidats basés au Cameroun / en Afrique.
const REMOTIVE_OPEN_LOCATIONS = /worldwide|anywhere|africa|cameroon|cameroun|emea|global|international/i

export function parseRemotiveJobs(data) {
  return (data?.jobs || [])
    .filter((job) => REMOTIVE_OPEN_LOCATIONS.test(job.candidate_required_location || 'Worldwide'))
    .map((job) => {
      const description = htmlToText(job.description || '').slice(0, 5000)
      return {
        id: `remotive_${job.id}`,
        source: 'Remotive',
        url: job.url,
        title: clean(job.title),
        company: clean(job.company_name),
        city: 'Télétravail',
        country: 'International',
        contractType: contractFromText(job.job_type || ''),
        description,
        contactEmails: [],
        publishedAt: isoDay(new Date(job.publication_date)),
        expiresAt: null,
        detailsFetched: true
      }
    })
}

export async function listRemotive() {
  const text = await fetchText('https://remotive.com/api/remote-jobs?limit=80', { timeoutMs: 30000, accept: 'application/json' })
  return parseRemotiveJobs(JSON.parse(text))
}

// ─── Educarriere (Côte d'Ivoire) ──────────────────────────────────────────────

const EDUCARRIERE = 'https://www.educarriere.ci'
const EDU_MAX_DETAILS = 15

function parseFrenchDate(value = '') {
  const match = value.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  return match ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : null
}

export function parseEducarriereList(html) {
  const $ = cheerio.load(html)
  const offers = new Map()
  $('a.ej-idx-poste[href*="/offre-"]').each((_, link) => {
    const url = $(link).attr('href')
    const id = url?.match(/offre-(\d+)/)?.[1]
    if (!id || offers.has(id)) return
    const card = $(link).closest('.ej-idx-content')
    offers.set(id, {
      id: `educarriere_${id}`,
      source: 'Educarriere',
      url: new URL(url, EDUCARRIERE).href,
      title: clean($(link).text()),
      company: clean(card.find('.ej-idx-societe').text()),
      city: 'Abidjan',
      country: "Côte d'Ivoire",
      contractType: contractFromText(clean(card.find('.ej-idx-type').text())),
      description: '',
      contactEmails: [],
      publishedAt: null,
      expiresAt: null,
      detailsFetched: false
    })
  })
  return [...offers.values()]
}

export function parseEducarriereDetail(html) {
  const $ = cheerio.load(html)
  const bodyText = clean($('body').text())
  const description = $('.offer-description-wrap').length ? htmlToText($('.offer-description-wrap').first().html()).slice(0, 5000) : ''
  return {
    publishedAt: parseFrenchDate(bodyText.match(/Publi[ée]e? le\s*([\d/]+)/i)?.[1] || ''),
    expiresAt: parseFrenchDate(bodyText.match(/Date limite\s*([\d/]+)/i)?.[1] || ''),
    description,
    contactEmails: extractEmails(description),
    detailsFetched: true
  }
}

export async function listEducarriere() {
  return parseEducarriereList(await fetchText(`${EDUCARRIERE}/`, { timeoutMs: 30000 })).slice(0, EDU_MAX_DETAILS)
}

// ─── Lecture de plusieurs pages (une page en panne ne bloque pas les autres) ──

async function listPages(pages, parse) {
  const results = await Promise.allSettled(pages.map(async ([url, ...args]) => parse(await fetchText(url), ...args)))
  return results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
}

// Page d'une offre décrite au format standard JobPosting (FNE, Africarrières).
export function parseJobPosting(html) {
  const $ = cheerio.load(html)
  const job = $('script[type="application/ld+json"]').map((_, script) => {
    try { return JSON.parse($(script).text()) } catch { return null }
  }).get().find((data) => data['@type'] === 'JobPosting')
  if (!job) throw new Error('fiche JobPosting absente')
  // Jour écrit par le site : toISOString() décalerait « 2027-01-08T00:00:00+01:00 » au 7 janvier.
  const day = (value) => String(value || '').match(/^\d{4}-\d{2}-\d{2}/)?.[0] || null
  const description = htmlToText(job.description || '').slice(0, 5000)
  return {
    publishedAt: day(job.datePosted),
    expiresAt: day(job.validThrough),
    description,
    contactEmails: extractEmails(description),
    detailsFetched: true
  }
}

// ─── FNE, Fonds National de l'Emploi (Cameroun) ───────────────────────────────

const FNE = 'https://fnecm.org'
const FNE_PAGES = 6 // 12 offres par page : toutes les offres ouvertes (70 en décembre 2026)

export function parseFneList(html) {
  const $ = cheerio.load(html)
  return $('.offre-card').map((_, card) => {
    const link = $(card).find('.offre-card-metier a').first()
    const url = link.attr('href')
    if (!url) return null
    return offer({
      id: `fne_${url.split('/').pop()}`,
      source: 'FNE',
      url: new URL(url, FNE).href,
      title: clean(link.text()),
      company: "Fonds National de l'Emploi",
      city: clean($(card).find('.offre-card-row span').first().text()) || 'Cameroun',
      contractType: clean($(card).find('.badge').first().text()).toUpperCase()
    })
  }).get()
}

export const listFne = () => listPages(
  Array.from({ length: FNE_PAGES }, (_, index) => [`${FNE}/offres?page=${index + 1}&par_page=12`]), parseFneList)

// ─── Africarrières (Cameroun et pays voisins) ─────────────────────────────────

const AFRICARRIERES = 'https://africarrieres.com'
const AFRICARRIERES_PAGES = [
  ['cameroun', 'Cameroun'], ['cameroun', 'Cameroun', 2], ['gabon', 'Gabon'], ['congo', 'Congo'],
  ['tchad', 'Tchad'], ['centrafrique', 'Centrafrique'], ['guinee-equatoriale', 'Guinée équatoriale']
]

export function parseAfricarrieresList(html, country) {
  const $ = cheerio.load(html)
  return $('a[href*="/emplois/"]').has('h3').map((_, card) => {
    const url = $(card).attr('href')
    // Sous le titre : entreprise (p), puis ville, contrat et parfois salaire (span).
    const title = $(card).find('h3').first()
    const [city, contractType = ''] = title.nextAll('div').first().children('span').map((__, span) => clean($(span).text())).get()
    return offer({
      id: `africarrieres_${country}_${url.split('/').pop()}`,
      source: 'Africarrières',
      url: new URL(url, AFRICARRIERES).href,
      title: clean(title.text()),
      company: clean(title.next('p').text()),
      city: city || country,
      country,
      contractType: contractType.toUpperCase()
    })
  }).get()
}

export const listAfricarrieres = () => listPages(
  AFRICARRIERES_PAGES.map(([path, country, page = 1]) => [`${AFRICARRIERES}/${path}/fr/emplois?page=${page}`, country]), parseAfricarrieresList)

// ─── ONAPE (Tchad) ────────────────────────────────────────────────────────────

const ONAPE = 'https://onape.td'

export function parseOnapeList(html) {
  const $ = cheerio.load(html)
  return $('li.job_listing').map((_, item) => {
    const url = $(item).find('a[href*="/poste/"]').attr('href')
    if (!url) return null
    const [title, company = ''] = $(item).find('.job-title .title').map((__, node) => clean($(node).text())).get()
    return offer({
      id: `onape_${$(item).attr('class').match(/post-(\d+)/)?.[1] || url}`,
      source: 'ONAPE',
      url: new URL(url, ONAPE).href,
      title,
      company,
      city: clean($(item).find('.location').text()) || 'Tchad',
      country: 'Tchad',
      publishedAt: $(item).find('time').attr('datetime') || null,
      expiresAt: $(item).text().match(/Expirer le\s*(\d{4}-\d{2}-\d{2})/)?.[1] || null
    })
  }).get()
}

export const listOnape = () => listPages([[`${ONAPE}/offres-recemment-publiees/`]], parseOnapeList)

// ─── ACPE (Congo) ─────────────────────────────────────────────────────────────

const ACPE = 'https://www.acpe.cg'

export function parseAcpeList(html) {
  const $ = cheerio.load(html)
  return $('.job-card').map((_, card) => {
    const url = $(card).find('a[href*="/details-offre-emplois/"]').attr('href')
    if (!url) return null
    const [city, contractType = ''] = $(card).find('.job-cats').map((__, node) => clean($(node).text())).get()
    return offer({
      id: `acpe_${url.split('/').pop()}`,
      source: 'ACPE',
      url: new URL(url, ACPE).href,
      title: clean($(card).find('h4').text()),
      company: clean($(card).find('.company-info h5').text()),
      city: city || 'Congo',
      country: 'Congo',
      contractType: contractType.toUpperCase()
    })
  }).get()
}

export function parseAcpeDetail(html) {
  const $ = cheerio.load(html)
  const row = (label) => clean($('li').filter((_, item) => clean($(item).children('span').first().text()) === label).first().children('strong').text())
  const block = $('.card-header').filter((_, header) => clean($(header).text()) === 'Description du poste').next('.card-body')
  const description = block.length ? htmlToText(block.html()).slice(0, 5000) : ''
  return {
    title: clean($('h1').first().text()), // la liste coupe les longs titres (« … »)
    publishedAt: parseFrenchDate(row('Publiée le')),
    expiresAt: parseFrenchDate(row('Date limite')),
    description,
    contactEmails: extractEmails(description),
    detailsFetched: true
  }
}

export const listAcpe = () => listPages([[`${ACPE}/offres-emplois`]], parseAcpeList)

// ─── Jobberman (Nigeria, Ghana) ───────────────────────────────────────────────

// « Posted 3 days ago », « Posted 1 week ago », « Posted today » → date
export function postedAgoToDate(text = '', now = Date.now()) {
  const value = text.toLowerCase()
  if (/today|just now|hours? ago|minutes? ago/.test(value)) return isoDay(new Date(now))
  if (/yesterday/.test(value)) return isoDay(new Date(now - 86400000))
  const match = value.match(/(\d+)\s*(day|week|month)s?\s+ago/)
  if (!match) return null
  const days = Number(match[1]) * ({ day: 1, week: 7, month: 30 }[match[2]])
  return isoDay(new Date(now - days * 86400000))
}

const JOBBERMAN_COUNTRIES = [['jobberman.com', 'Nigeria'], ['jobberman.com.gh', 'Ghana']]

export function parseJobbermanList(html, { country = 'Nigeria', base = 'https://www.jobberman.com' } = {}) {
  const $ = cheerio.load(html)
  const offers = []
  $('[data-cy="listing-cards-components"]').each((_, card) => {
    const link = $(card).find('a[data-cy="listing-title-link"]').first()
    const url = link.attr('href')
    if (!url) return
    const text = clean($(card).text())
    const title = clean(link.text())
    const description = clean($(card).find('[data-cy="description-tile"]').text()) || ''
    // « … Lagos Full Time Confidential Apply » → ville avant le type de poste
    const place = text.match(/([A-Z][A-Za-z .'-]{1,40}?)\s+(Full Time|Part Time|Contract|Internship|Remote|Freelance|Temporary)/)
    // Entreprise : le paragraphe juste sous le titre (le premier caractère de la carte est l'initiale du logo)
    const company = clean(link.closest('h3').next('p').text())
    offers.push({
      id: `jobberman_${url.split('-').pop()}`,
      source: 'Jobberman',
      url: new URL(url, base).href,
      title,
      company: company.length < 90 ? company : '',
      city: place ? clean(place[1]) : country,
      country,
      contractType: contractFromText(place?.[2] || text),
      description,
      contactEmails: [],
      publishedAt: postedAgoToDate(text.match(/Posted\s+[^|]{1,25}?(?:ago|today|yesterday)/i)?.[0] || ''),
      expiresAt: null,
      detailsFetched: false
    })
  })
  return offers.filter((offer) => offer.title && offer.publishedAt)
}

export async function listJobberman() {
  const results = await Promise.allSettled(JOBBERMAN_COUNTRIES.map(async ([domain, country]) => {
    const base = `https://www.${domain}`
    return parseJobbermanList(await fetchText(`${base}/jobs`), { country, base })
  }))
  return results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
}
