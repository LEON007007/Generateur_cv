/**
 * Offres d'emploi réelles, lues sur plus de 50 sites africains (fetch natif + cheerio). Leur nombre est annoncé partout
 * dans l'application : voir SITE_COUNT, vérifié par jobSources.test.js.
 * Sources :
 *  - JobInfoCamer   : liste + page de chaque offre (vraie date, description, email du recruteur)
 *  - Offre-emploi.cm: liste (date, ville, résumé)
 *  - JobInCamer, CameroonJobs.net, MinaJobs (un site par pays)
 *  - Voir jobSourcesAfrica.model.js (pays voisins, ONG, télétravail), jobSourcesPetits.model.js (petits boulots) et jobSourcesPays.model.js (reste de l'Afrique)
 * Emploi.cm a été retiré le 28/12/2026 : il refuse les programmes (page « Just a moment »), rien n'en venait.
 * Les détails lus sur la page de chaque offre sont mis en cache (mémoire + table Supabase `job_offers`).
 */

import { loadPage, readPage } from './jobPage.model.js'
import { getKnownOffers, getRecentOffers, saveOffers } from './jobCatalog.model.js'
import {
  listAcpe, listAfricarrieres, listAfriqueEmplois, listCameroonDesks, listEducarriere, listFne, listGoAfrica, listHimalayas, listHotNigerianJobs,
  listInfosConcours, listJobberman, listJobRapide, listMediaCongo, listMyJobMag, listOnape, listRemotive, listUnjobnet,
  offer, parseAcpeDetail, parseEducarriereDetail, parseInfosConcoursDetail, parseJobPosting
} from './jobSourcesAfrica.model.js'
import { COUNTRY_SITES, listCountrySite } from './jobSourcesPays.model.js'
import { listEmploisCameroun, listJobCameroun, listTaf4all, parseTaf4allDetail, TAF4ALL_COUNTRIES } from './jobSourcesPetits.model.js'
import { findOffers } from '../../douzcv-react/src/controllers/smallJobs.js'

const RESULTS_TTL_MS = 10 * 60 * 1000 // résultats d'une recherche : 10 min
const DETAILS_TTL_MS = 6 * 60 * 60 * 1000 // page d'une offre : 6 h
const MAX_SEARCHES = 200 // mots-clés gardés en mémoire
const MAX_DETAILS = 3000 // pages d'offres gardées en mémoire
// Connexion lente ou site chargé : les pages arrivent en 5 à 20 s.
const LIST_TIMEOUT_MS = 22000
const DETAIL_TIMEOUT_MS = 12000 // Educarriere met 8 à 10 s : coupée avant, sa page serait redemandée à chaque recherche
const DETAILS_BUDGET_MS = 15000
const DETAIL_CONCURRENCY = 4
const MAX_WAIT_MS = 30000 // une personne attend la réponse : au-delà, les sites lents seront dans la prochaine recherche

const resultsCache = new Map()
const detailsCache = new Map()

// Caches bornés : au-delà de la limite, l'entrée la plus ancienne est retirée.
function remember(cache, key, value, max) {
  cache.delete(key)
  cache.set(key, value)
  if (cache.size > max) cache.delete(cache.keys().next().value)
}

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml',
  'Accept-Language': 'fr-FR,fr;q=0.9'
}

// Adresses qui ne sont pas celles d'un recruteur.
const IGNORED_EMAILS = [/@jobinfocamer\.com$/i, /@emploi\.cm$/i, /@offre-emploi\.cm$/i, /@(example|domain|email)\.(com|fr)$/i, /\.(png|jpe?g|gif|webp|svg)$/i]

const clean = (text = '') => text.replace(/\s+/g, ' ').trim()

function extractEmails(text = '') {
  const found = text.match(/(?<![a-z0-9._%+-])[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []
  return [...new Set(found.map((email) => email.toLowerCase().replace(/\.$/, '')))]
    .filter((email) => !IGNORED_EMAILS.some((pattern) => pattern.test(email)))
    .slice(0, 3)
}

// "25-11-2026", "25/11/2026" ou "30.11.2026" → "2026-11-25"
const MONTHS = { jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, avr: 4, may: 5, mai: 5, jun: 6, juin: 6, jul: 7, juil: 7, aug: 8, aou: 8, sep: 9, oct: 10, nov: 11, dec: 12 }

function parseDate(value = '') {
  // "30-Nov-2026" (mois en lettres, anglais ou français)
  const named = value.normalize('NFD').replace(/[̀-ͯ]/g, '').match(/(\d{1,2})[-\s]([a-z]{3,4})[a-z]*\.?[-\s](\d{4})/i)
  const month = named && MONTHS[named[2].toLowerCase()]
  if (month) return `${named[3]}-${String(month).padStart(2, '0')}-${named[1].padStart(2, '0')}`
  const iso = value.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const fr = value.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/)
  return fr ? `${fr[3]}-${fr[2].padStart(2, '0')}-${fr[1].padStart(2, '0')}` : null
}

function daysAgo(isoDate) {
  if (!isoDate) return null
  return Math.max(0, Math.floor((Date.now() - new Date(`${isoDate}T00:00:00Z`).getTime()) / 86400000))
}

async function fetchHtml(url, timeoutMs = LIST_TIMEOUT_MS) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { headers: HEADERS, signal: controller.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await readPage(response)
  } finally {
    clearTimeout(timeout)
  }
}

// Texte lisible d'un bloc HTML (puces et paragraphes conservés).
function blockText($, element) {
  const $copy = $(element).clone()
  $copy.find('script, style, ins').remove()
  $copy.find('li').each((_, li) => { $(li).prepend('• ') })
  $copy.find('br, p, li, h1, h2, h3, h4, div').each((_, node) => { $(node).append('\n') })
  return $copy.text().split('\n').map(clean).filter(Boolean).join('\n')
}

// ─── JobInfoCamer ─────────────────────────────────────────────────────────────

const JIC = 'https://www.jobinfocamer.com'

async function listJobInfoCamer(query) {
  const urls = query ? [`${JIC}/search/?job-search=${encodeURIComponent(query)}`] : [`${JIC}/`, `${JIC}/search/?p=2`]
  const pages = await Promise.allSettled(urls.map((url) => fetchHtml(url)))
  const offers = []
  for (const page of pages) {
    if (page.status !== 'fulfilled') continue
    const $ = loadPage(page.value)
    $('tr').each((_, row) => {
      const link = $(row).find('a[href^="/job/"]').first()
      const id = link.attr('href')?.match(/^\/job\/(\d+)\//)?.[1]
      const title = clean(link.text())
      if (!id || title.length < 3) return
      // <p>Entreprise &nbsp;<a><i class="fa-map-marker"></i></a> Ville</p>
      const paragraph = $(row).find('p').first()
      const textNodes = paragraph.contents().filter((__, node) => node.type === 'text')
      const company = clean(textNodes.first().text())
      const city = clean(textNodes.last().text())
      offers.push(offer({
        id: `jic_${id}`,
        source: 'JobInfoCamer',
        url: `${JIC}${link.attr('href')}`,
        title,
        company,
        city: city && city !== company ? city : 'Cameroun',
        contractType: clean($(row).find('span.label').first().text()).toUpperCase()
      }))
    })
  }
  return offers
}

function parseJobInfoCamerDetail(html) {
  const $ = loadPage(html)
  const fields = {}
  $('.detail-job td').each((_, cell) => {
    const [label, ...rest] = clean($(cell).text()).split(/\s*:\s*/)
    if (rest.length) fields[label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'")] = rest.join(':').trim()
  })
  const description = blockText($, $('.job-description').first()).slice(0, 5000)
  return {
    publishedAt: parseDate(fields['poste'] || ''),
    expiresAt: parseDate(fields['date expiration'] || ''),
    company: fields["nom de l'employeur"] || undefined,
    city: fields['lieu'] || undefined,
    contractType: fields["type d'emploi"]?.toUpperCase() || undefined,
    description,
    contactEmails: extractEmails(`${description}\n${$('body').text()}`),
    detailsFetched: true
  }
}

// Complète les offres JobInfoCamer avec leur page (cache mémoire → base → téléchargement).
// Page d'une offre d'un autre site : description (bloc indiqué) et email du recruteur.
function genericDetailParser(contentSelector) {
  return (html) => {
    const $ = loadPage(html)
    const content = $(contentSelector).first()
    const description = content.length ? blockText($, content).slice(0, 5000) : ''
    return { description: description || undefined, contactEmails: extractEmails(description), detailsFetched: true }
  }
}

// Complète des offres avec leur page (cache mémoire → base → téléchargement).
async function withDetails(list, parseDetail, concurrency = DETAIL_CONCURRENCY) {
  const now = Date.now()
  // Une offre listée deux fois ferait refuser tout l'enregistrement dans le catalogue.
  const offers = [...new Map(list.map((item) => [item.id, item])).values()]
  const missing = offers.filter((item) => !(detailsCache.has(item.id) && now - detailsCache.get(item.id).at < DETAILS_TTL_MS))
  const known = await getKnownOffers(missing.map((item) => item.id))
  for (const [id, item] of known) remember(detailsCache, id, { at: now, offer: item }, MAX_DETAILS)

  const toFetch = missing.filter((item) => !known.has(item.id))
  // Gardées avant de lire leurs pages : une lecture arrêtée en route ne les perd pas.
  await saveOffers(toFetch, { onlyNew: true })
  const deadline = now + DETAILS_BUDGET_MS
  const fetched = []
  let next = 0
  const worker = async () => {
    while (next < toFetch.length && Date.now() < deadline) {
      const item = toFetch[next++]
      try {
        const details = parseDetail(await fetchHtml(item.url, Math.min(DETAIL_TIMEOUT_MS, Math.max(1000, deadline - Date.now()))))
        const enriched = { ...item, ...Object.fromEntries(Object.entries(details).filter(([, value]) => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && !value.length && item['contactEmails']?.length))) }
        remember(detailsCache, item.id, { at: Date.now(), offer: enriched }, MAX_DETAILS)
        fetched.push(enriched)
      } catch (error) {
        console.warn(`[jobs] Page d’offre indisponible (${item.url}) : ${error.message}`)
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  await saveOffers(fetched)
  return offers.map((item) => detailsCache.get(item.id)?.offer || item)
}

// ─── Offre-emploi.cm ──────────────────────────────────────────────────────────

const OFFRE_EMPLOI_CM = 'https://www.offre-emploi.cm'

async function listOffreEmploiCm(query) {
  const urls = query ? [`${OFFRE_EMPLOI_CM}/?s=${encodeURIComponent(query)}`] : [`${OFFRE_EMPLOI_CM}/`, `${OFFRE_EMPLOI_CM}/page/2/`]
  const pages = await Promise.allSettled(urls.map((url) => fetchHtml(url)))
  const offers = []
  for (const page of pages) {
    if (page.status !== 'fulfilled') continue
    const $ = loadPage(page.value)
    $('article.js_result_row').each((_, article) => {
      const link = $(article).find('.jobTitle a').first()
      const href = link.attr('href')
      if (!href) return
      // "Offre d’emploi 2026 : Agent(e) Support et Client – NovaSend Cameroun"
      const rawTitle = clean(link.text()).replace(/^(offre d[’']emploi|avis de recrutement|recrutement)[^:]*:\s*/i, '')
      const [title, company = ''] = rawTitle.split(/\s+[–-]\s+(?=[^–-]+$)/)
      const description = clean($(article).find('.preview').text())
      offers.push(offer({
        id: `oecm_${href.match(/-(\d+)\/?$/)?.[1] || href}`,
        source: 'Offre-emploi.cm',
        url: href,
        title: clean(title),
        company: clean(company),
        city: clean($(article).find('.location a[href*="/tout-le-cameroun/"]').last().text()) || 'Cameroun',
        description,
        contactEmails: extractEmails(description),
        publishedAt: parseDate($(article).find('time').attr('datetime') || '')
      }))
    })
  }
  return offers
}

// ─── JobInCamer.com ───────────────────────────────────────────────────────────

const JOBINCAMER = 'https://www.jobincamer.com'

async function listJobInCamer(query) {
  const urls = query ? [`${JOBINCAMER}/?search_api_fulltext=${encodeURIComponent(query)}`] : [`${JOBINCAMER}/`, `${JOBINCAMER}/?page=1`]
  const pages = await Promise.allSettled(urls.map((url) => fetchHtml(url)))
  const offers = []
  for (const page of pages) {
    if (page.status !== 'fulfilled') continue
    const $ = loadPage(page.value)
    $('.media-body').each((_, body) => {
      const link = $(body).find('.media-heading a').first()
      const href = link.attr('href')
      if (!href?.startsWith('/job/')) return
      // "Entreprise | Lieu | Publié le 30-11-2026 | Postuler avant le 25-12-2026"
      const parts = clean($(body).text()).split('|').map(clean)
      const rawTitle = clean(link.text())
      const company = clean($(body).find('a[href^="/employer/"]').first().text())
      offers.push(offer({
        id: `jobincamer_${href.replace('/job/', '')}`,
        source: 'JobInCamer',
        url: `${JOBINCAMER}${href}`,
        // "Lin Business recrute une Créatrice…" → "Créatrice…"
        title: rawTitle.replace(new RegExp(`^${company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+recrute\\s+(un\\(e\\)|une|un|des)?\\s*`, 'i'), '') || rawTitle,
        company,
        city: parts.find((part) => !/publi|postuler/i.test(part) && part !== rawTitle && !part.includes(company)) || 'Cameroun',
        publishedAt: parseDate(parts.find((part) => /publi/i.test(part)) || ''),
        expiresAt: parseDate(parts.find((part) => /postuler avant/i.test(part)) || '')
      }))
    })
  }
  return offers
}

// ─── MinaJobs (un sous-domaine par pays) ──────────────────────────────────────

const MINAJOBS_COUNTRIES = { cm: 'Cameroun', ga: 'Gabon', td: 'Tchad', cg: 'Congo', cd: 'RD Congo', ci: 'Côte d\'Ivoire', sn: 'Sénégal', bj: 'Bénin', bf: 'Burkina Faso' }

async function listMinaJobs(query) {
  const urls = Object.keys(MINAJOBS_COUNTRIES).map((code) => `https://${code}.minajobs.net/emplois${query ? `?q=${encodeURIComponent(query)}` : ''}`)
  if (!query) urls.push('https://cm.minajobs.net/emplois?page=2')
  const pages = await Promise.allSettled(urls.map((url) => fetchHtml(url)))
  const offers = []
  for (const [index, page] of pages.entries()) {
    if (page.status !== 'fulfilled') continue
    const base = new URL(urls[index])
    const country = MINAJOBS_COUNTRIES[base.hostname.split('.')[0]]
    const $ = loadPage(page.value)
    $('a[href^="/emplois/"]').each((_, card) => {
      const title = clean($(card).find('h3').first().text())
      if (!title) return
      // Les appels d'offres ne sont pas des emplois.
      if (/appel d[’']offres?/i.test(`${title} ${$(card).text()}`)) return
      const [company = '', city = ''] = $(card).find('li').map((__, li) => clean($(li).text())).get()
      const href = $(card).attr('href')
      offers.push(offer({
        id: `minajobs_${href.match(/-(\d+)$/)?.[1] || href}`,
        source: 'MinaJobs',
        url: `${base.origin}${href}`,
        title,
        company: company.replace(/\s*-\s*Cameroun$/i, ''),
        city: city.replace(/\s+et Région.*$/i, '') || country,
        country,
        publishedAt: parseDate($(card).find('time').attr('datetime') || '')
      }))
    })
  }
  return offers
}

// ─── CameroonJobs.net ─────────────────────────────────────────────────────────

const CAMEROONJOBS = 'https://www.cameroonjobs.net'

async function listCameroonJobsNet() {
  const $ = loadPage(await fetchHtml(`${CAMEROONJOBS}/`))
  const offers = []
  $('.attachment-block').each((_, block) => {
    const link = $(block).find('h4 a').first()
    const href = link.attr('href')
    if (!href?.includes('view-job-post.php')) return
    // "Référent EHA - TCHAD/CAMEROUN (PUI)" → poste + organisation entre parenthèses
    const rawTitle = clean(link.text())
    const org = rawTitle.match(/\(([^()]+)\)\s*$/)?.[1] || ''
    // "Maroua | Far North Region On Site | | Fix Term Contract | | Officer | | Closing date: 01-Jan-2027 | Posted on 30-Nov-2026"
    const parts = clean($(block).find('.attachment-text').text()).split('|').map(clean).filter(Boolean)
    offers.push(offer({
      id: `cameroonjobs_${href.match(/id=(\d+)/)?.[1] || href}`,
      source: 'CameroonJobs.net',
      url: new URL(href, `${CAMEROONJOBS}/`).href,
      title: org ? rawTitle.replace(/\s*\([^()]+\)\s*$/, '') : rawTitle,
      company: org,
      city: parts[0]?.replace(/^cameroonjobs\.net\s*/i, '').replace(/\s+Region.*$/i, '') || 'Cameroun',
      contractType: (parts.find((part) => /contract|cdi|cdd|stage|internship|consult/i.test(part)) || '').toUpperCase(),
      publishedAt: parseDate(parts.find((part) => /posted/i.test(part)) || ''),
      expiresAt: parseDate(parts.find((part) => /closing/i.test(part)) || '')
    }))
  })
  return offers
}

// ─── Recherche ────────────────────────────────────────────────────────────────

// Offres sans page à lire : gardées aussi dans le catalogue, qui prend le relais les jours où le site ne répond pas.
const kept = (list) => async (query) => {
  const offers = await list(query)
  await saveOffers([...new Map(offers.map((item) => [item.id, item])).values()])
  return offers
}
// Sans date réelle, l'offre n'est pas affichée (on ne sait pas si elle est récente).
const dated = (offers) => offers.filter((item) => item.publishedAt)

// Sites qui savent chercher un mot-clé.
const SEARCHED = {
  JobInfoCamer: (query) => listJobInfoCamer(query).then((offers) => withDetails(offers, parseJobInfoCamerDetail)),
  'Offre-emploi.cm': kept(listOffreEmploiCm),
  JobInCamer: (query) => listJobInCamer(query).then((offers) => withDetails(offers, genericDetailParser('.field--name-body'))),
  MinaJobs: (query) => listMinaJobs(query).then((offers) => withDetails(offers, parseJobPosting))
}
// Les autres listent leurs offres récentes, les mêmes pour tout le monde.
const SHARED = {
  'CameroonJobs.net': kept(() => listCameroonJobsNet()),
  CameroonDesks: kept(() => listCameroonDesks()),
  Remotive: kept(() => listRemotive()),
  Educarriere: () => listEducarriere().then((offers) => withDetails(offers, parseEducarriereDetail)).then(dated),
  FNE: () => listFne().then((offers) => withDetails(offers, parseJobPosting)),
  Africarrières: () => listAfricarrieres().then((offers) => withDetails(offers, parseJobPosting)),
  ONAPE: () => listOnape().then((offers) => withDetails(offers, genericDetailParser('.job-description'))),
  ACPE: () => listAcpe().then((offers) => withDetails(offers, parseAcpeDetail)),
  Jobberman: kept(() => listJobberman()),
  'Infos Concours': () => listInfosConcours().then((offers) => withDetails(offers, parseInfosConcoursDetail)),
  GoAfrica: () => listGoAfrica().then((offers) => withDetails(offers, parseJobPosting)),
  UNjobnet: () => listUnjobnet().then((offers) => withDetails(offers, parseJobPosting)).then(dated),
  MediaCongo: kept(() => listMediaCongo()),
  JobRapide: kept(() => listJobRapide()),
  AfriqueEmplois: kept(() => listAfriqueEmplois()),
  MyJobMag: kept(() => listMyJobMag()),
  HotNigerianJobs: kept(() => listHotNigerianJobs()),
  Himalayas: kept(() => listHimalayas()),
  Taf4All: () => listTaf4all().then((offers) => withDetails(offers, parseTaf4allDetail, 2)),
  'Job Cameroun': kept(() => listJobCameroun()),
  EmploisCameroun: () => listEmploisCameroun().then((offers) => withDetails(offers, parseJobPosting)),
  ...Object.fromEntries(COUNTRY_SITES.map((site) => [site.name, () => listCountrySite(site)]))
}
// Une même lecture peut couvrir plusieurs sites (une adresse par pays).
const SITES_OF = { MinaJobs: Object.keys(MINAJOBS_COUNTRIES).length, Jobberman: 2, MyJobMag: 2, Taf4All: TAF4ALL_COUNTRIES.length }
const sitesOf = (name) => SITES_OF[name] || 1
const ALL_SITES = [...Object.keys(SEARCHED), ...Object.keys(SHARED)]
export const SITE_COUNT = ALL_SITES.reduce((total, name) => total + sitesOf(name), 0)

// Une lecture commune sert 10 minutes à tout le monde, quel que soit le mot-clé cherché.
const sharedReads = new Map()
function readShared(name) {
  const last = sharedReads.get(name)
  if (last && Date.now() - last.at < RESULTS_TTL_MS) return last.offers
  const offers = SHARED[name]()
  sharedReads.set(name, { at: Date.now(), offers })
  // Panne ou page vide : le prochain qui demande réessaie.
  offers.then((list) => { if (!list.length) sharedReads.delete(name) }, () => sharedReads.delete(name))
  return offers
}

const normalize = (value = '') => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

// Taf4All recopie aussi les autres sites : l'annonce d'origine l'emporte, le recruteur y est joignable directement.
function withoutCopies(offers) {
  const originals = new Set(offers.filter((item) => item.source !== 'Taf4All').map((item) => normalize(item.title)))
  return offers.filter((item) => item.source !== 'Taf4All' || !originals.has(normalize(item.title)))
}

/** Rejette après `ms` ; la lecture en cours continue pour la prochaine recherche. */
function within(promise, ms) {
  if (ms === Infinity) return promise
  let timer
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`pas de réponse en ${ms / 1000} s`)), ms) })
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}

const running = new Map()

/**
 * Lit tous les sites. Liste brute mise en cache par mot-clé : changer de période ne relit pas les sites, même pendant la lecture.
 * @returns {Promise<{ at: number, jobs: object[], fresh: object[], sites: number, failed: string[] }>}
 *   fresh : offres que le catalogue n'avait pas ; failed : noms des sites qui n'ont pas répondu
 */
export async function collectOffers(keyword = '', names = ALL_SITES, maxWait = Infinity) {
  const cacheKey = `${normalize(keyword)}|${names.length}`
  const cached = resultsCache.get(cacheKey)
  if (cached && Date.now() - cached.at < RESULTS_TTL_MS) return cached
  const runKey = `${cacheKey}|${maxWait}`
  if (!running.has(runKey)) running.set(runKey, readSites(keyword, names, maxWait, cacheKey).finally(() => running.delete(runKey)))
  return running.get(runKey)
}

async function readSites(keyword, names, maxWait, cacheKey) {
  // Les offres déjà gardées complètent la lecture : site en panne, ou offre récente passée en deuxième page (celle lue à l'instant l'emporte).
  const saved = keyword ? [] : getRecentOffers()
  const failed = []
  const fail = (name) => failed.push(...Array(sitesOf(name)).fill(name))
  const results = await Promise.all(names.map(async (name) => {
    try {
      const offers = await within(SEARCHED[name] ? SEARCHED[name](keyword) : readShared(name), maxWait)
      // Sans mot-clé, un site qui ne liste rien est en panne ou a changé ses pages.
      if (!offers.length && !(keyword && SEARCHED[name])) fail(name)
      return offers
    } catch (error) {
      console.warn(`[jobs] Source ${name} indisponible : ${error.message}`)
      fail(name)
      return []
    }
  }))
  const known = new Map((await saved).map((item) => [item.url, item]))
  const jobs = withoutCopies([...new Map([...known, ...results.flat().map((item) => [item.url, item])]).values()])
  const fresh = jobs.filter((item) => !known.has(item.url) || (item.detailsFetched && !known.get(item.url).detailsFetched))
  const all = { at: Date.now(), jobs, fresh, sites: SITE_COUNT, failed }
  // Lecture ratée pour la plupart des sites : pas gardée, la prochaine demande réessaie.
  if (failed.length < SITE_COUNT / 2) remember(resultsCache, cacheKey, all, MAX_SEARCHES)
  return all
}

// Sites lus pour une recherche de l'administration : ceux du Cameroun, pour répondre vite.
const CAMEROON_SITES = [...Object.keys(SEARCHED), 'FNE', 'CameroonJobs.net', 'CameroonDesks', 'Infos Concours', 'Taf4All', 'Job Cameroun', 'EmploisCameroun']

/** Offres du Cameroun dont le poste ou l'entreprise contient ces mots, publiées depuis 30 jours et encore ouvertes. */
export async function searchCameroon(query) {
  const { jobs } = await collectOffers(query, CAMEROON_SITES, MAX_WAIT_MS)
  const today = new Date().toISOString().slice(0, 10)
  return findOffers(jobs.filter((item) => item.country === 'Cameroun' && item.publishedAt && daysAgo(item.publishedAt) <= 30 && (!item.expiresAt || item.expiresAt >= today)), query)
}

/**
 * @param {Object} params
 * @param {string} [params.query] mot-clé (ex. titre du CV)
 * @param {string} [params.city] ville ("" pour toutes)
 * @param {number} [params.days] 1 (24 h), 7, 21 ou 30 jours
 * @param {'saved'|'new'} [params.part] 'saved' : le catalogue seul, tout de suite ; 'new' : ce que les sites y ajoutent ; sinon les deux
 */
export async function searchJobOffers({ query = '', city = '', days = 30, part } = {}) {
  const maxDays = [1, 7, 21, 30].includes(Number(days)) ? Number(days) : 30
  const keyword = query.trim()
  const cityFilter = normalize(city)

  const read = async () => {
    if (part === 'saved') return withoutCopies(await getRecentOffers())
    const all = await collectOffers(keyword, ALL_SITES, MAX_WAIT_MS)
    return part === 'new' ? all.fresh : all.jobs
  }
  const jobs = await read()

  const today = new Date().toISOString().slice(0, 10)
  return jobs
    .map((item) => ({ ...item, daysAgo: daysAgo(item.publishedAt) }))
    .filter((item) => !item.expiresAt || item.expiresAt >= today)
    // Date inconnue : affichée seulement sur 30 jours.
    .filter((item) => (item.daysAgo == null ? maxDays >= 30 : item.daysAgo <= maxDays))
    .filter((item) => !cityFilter || normalize(item.city).includes(cityFilter))
    .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))
}
