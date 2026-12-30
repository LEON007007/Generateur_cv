/**
 * Petits boulots (nounou, ménagère, gardien, serveuse, chauffeur…), vérifiés le 30/12/2026, robots.txt respectés :
 *  - Taf4All (Cameroun, Gabon, Congo, Tchad, Centrafrique) : liste avec date, puis page de chaque offre (salaire, horaires)
 *  - Job Cameroun     : une page par rubrique (ménage, sécurité, restauration, transport, beauté)
 *  - EmploisCameroun  : Douala et Yaoundé, puis page de chaque offre
 * Seuls les petits boulots sont gardés : ces sites recopient pour le reste des offres déjà lues ailleurs.
 * Écartés ce jour-là : CoinAfrique (surtout des formations à vendre), Afribaba (des personnes qui cherchent un emploi), Expat (deux annonces),
 * PNPE Gabon (aucune date), Simoon CV (recopie Taf4All), Louma Jobs (interdit les robots), Jiji et Locanto (erreur 403).
 */
import { isSmallJob } from '../../douzcv-react/src/controllers/smallJobs.js'
import { loadPage } from './jobPage.model.js'
import { contractFromText, detectCity, fetchText, offer, parseFrenchDate, parseJobPosting, splitRecruitTitle } from './jobSourcesAfrica.model.js'

const RECENT_DAYS = 30
const TURN_MS = 7 * 60 * 1000
const clean = (text = '') => String(text).replace(/\s+/g, ' ').trim()
const daysBefore = (days, now = Date.now()) => new Date(now - days * 86400000).toISOString().slice(0, 10)
const keep = (offers) => offers.filter((item) => isSmallJob(item.title) && item.publishedAt >= daysBefore(RECENT_DAYS))

/** Une page qui ne répond pas n'empêche pas de garder les autres. */
async function readPages(pages, parse) {
  const results = await Promise.allSettled(pages.map(async ([url, ...args]) => parse(await fetchText(url), ...args)))
  if (results.every(({ status }) => status === 'rejected')) throw results[0].reason
  return keep(results.flatMap(({ value = [] }) => value))
}

/** « Recrutement d'une nounou résidente à Logbessou, Douala. » → « Nounou résidente à Logbessou, Douala ». */
export function plainTitle(value = '') {
  // « EDEN Consulting recherche un(e) Commis » se lit comme « EDEN Consulting recrute un(e) Commis ».
  const { company, title } = splitRecruitTitle(clean(value).replace(/\s(?:re)?cherche\s+(?=une?\b|des\b|\d)/i, ' recrute '))
  const text = title.replace(/^(?:recrutement|recherche|besoin)(?:\s+urgente?)?\s+(?:d['’]une?\s+|de\s+|des\s+|d['’])?/i, '').replace(/ (et|ou) d['’](?=une? )/g, ' $1 ').replace(/[\s.]+$/, '')
  return { company, title: text.charAt(0).toUpperCase() + text.slice(1) }
}

// ─── Taf4All ──────────────────────────────────────────────────────────────────

const TAF4ALL = 'https://www.taf4all.fr'
// 80 offres par jour au Cameroun, 100 par page : la première page suffit.
export const TAF4ALL_COUNTRIES = [['cameroun', 'Cameroun'], ['gabon', 'Gabon'], ['congo-brazzaville', 'Congo'], ['tchad', 'Tchad'], ['rca', 'Centrafrique']]
const HIDDEN_COMPANY = /^(?:incognito|confidentiel|recruteur confidentiel|anonyme|particulier|un particulier|entreprise de la place.*|non précisé)$/i

export function parseTaf4all(html, country) {
  const { jobs } = JSON.parse(loadPage(html)('#__NEXT_DATA__').text()).props.pageProps
  return jobs.map((job) => {
    const { company, title } = plainTitle(job.title)
    const employer = clean(company || job.company || '')
    return offer({
      id: `taf4all_${job.id}`, source: 'Taf4All', url: `${TAF4ALL}/offre/${job.id}`, title, company: HIDDEN_COMPANY.test(employer) ? '' : employer,
      city: clean(job.city || '') || country, country, publishedAt: String(job.published_at || '').slice(0, 10) || null
    })
  })
}

/** Leur date de fin est toujours « 60 jours après » : ce n'est pas celle du recruteur, elle n'est pas montrée. */
export function parseTaf4allDetail(html) {
  const details = parseJobPosting(html)
  const description = details.description.replace(/\s*\[Cliquez sur[\s\S]*?\]\s*$/i, '').replace(/^\[(.+)\]$/gm, '$1').trim()
  return { ...details, expiresAt: null, description }
}

/**
 * Le site répond « 503 » à quatre lectures simultanées : le Cameroun à chaque fois, un pays voisin à tour de rôle.
 * Toutes les 7 minutes : la lecture quotidienne de 7 h ne tombe pas toujours sur le même pays.
 * Le catalogue garde les offres des autres pays entre deux tours.
 */
export function taf4allPages(now = Date.now()) {
  const [home, ...neighbours] = TAF4ALL_COUNTRIES
  return [home, neighbours[Math.floor(now / TURN_MS) % neighbours.length]].map(([slug, country]) => [`${TAF4ALL}/emploi/${slug}`, country])
}

export const listTaf4all = () => readPages(taf4allPages(), parseTaf4all)

// ─── Job Cameroun ─────────────────────────────────────────────────────────────

const JOB_CAMEROUN = 'https://job-cameroun.com'
const JOB_CAMEROUN_PAGES = ['', ...['menage', 'securite', 'restauration', 'transport', 'beaute'].map((name) => `?categorie=${name}`)]

export function parseJobCameroun(html, now = Date.now()) {
  const $ = loadPage(html)
  return $('a.offre-card').map((_, card) => {
    const href = $(card).attr('href')
    const time = clean($(card).find('.offre-time').text()) // « Il y a 9h », « Il y a 2 jour(s) », « 02/12/2026 »
    const ago = time.match(/il y a (\d+) ?(jour)?/i)
    return offer({
      id: `jobcameroun_${href.match(/\/offre\/(\d+)/)?.[1]}`, source: 'Job Cameroun', url: new URL(href, JOB_CAMEROUN).href, ...plainTitle($(card).find('h3').text()),
      city: clean($(card).find('.offre-meta span').first().text().replace('📍', '')).split(' — ')[0] || 'Cameroun', description: clean($(card).find('.offre-card-desc').text()),
      publishedAt: ago ? daysBefore(ago[2] ? Number(ago[1]) : 0, now) : parseFrenchDate(time)
    })
  }).get()
}

export const listJobCameroun = () => readPages(JOB_CAMEROUN_PAGES.map((query) => [`${JOB_CAMEROUN}/offres${query}`]), (html) => parseJobCameroun(html))

// ─── EmploisCameroun ──────────────────────────────────────────────────────────

const EMPLOIS_CAMEROUN = 'https://emploiscameroun.com'

export function parseEmploisCameroun(html) {
  const $ = loadPage(html)
  return $('article.job-card').map((_, card) => {
    const link = $(card).find('h2 a').first()
    const href = link.attr('href') || ''
    const title = clean(link.text())
    return offer({
      id: `emploiscameroun_${href.match(/\/offre\/(\d+)/)?.[1]}`, source: 'EmploisCameroun', url: new URL(href, EMPLOIS_CAMEROUN).href, ...plainTitle(title),
      city: detectCity(title), contractType: contractFromText(title), publishedAt: parseFrenchDate($(card).find('.badge').first().text())
    })
  }).get()
}

export const listEmploisCameroun = () => readPages(['douala', 'yaounde'].map((city) => [`${EMPLOIS_CAMEROUN}/offres/${city}/`]), parseEmploisCameroun)
