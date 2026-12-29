/**
 * Sites d'emploi d'autres pays d'Afrique, vérifiés le 28/12/2026 (robots.txt respectés, une page lue par site).
 * Écartés ce jour-là : jobwebethiopia.com (site piraté, il ne publie plus que des publicités de casino), rekrute.com (postes en France),
 * mabumbe.com (refuse les programmes : erreur 403).
 * Non gardées dans le catalogue `job_offers` : il est lu 1 000 offres à la fois, elles en chasseraient celles du Cameroun et de ses voisins.
 */
import { loadPage } from './jobPage.model.js'
import { contractFromText, fetchText, htmlToText, offer, parseEnglishFeed, parseFrenchDate, parseJobbermanList, postedAgoToDate, rssItems, splitRecruitTitle } from './jobSourcesAfrica.model.js'

// Les plus récentes de chaque site, avec un résumé : la page « Offres » reste légère sur une connexion lente.
const MAX_PER_SITE = 14
const MAX_TEXT = 700
const RECENT_DAYS = 30

const clean = (text = '') => String(text).replace(/\s+/g, ' ').trim()
const isoDay = (time) => (Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10))
// « Dec 28, 2026 », « 28 Dec 2026 », « January 8, 2027 »
export const englishDay = (text = '') => isoDay(Date.parse(`${text.match(/[A-Z][a-z]+\.? \d{1,2}, \d{4}|\d{1,2} [A-Z][a-z]+ \d{4}/)?.[0]} UTC`))

const MONTHS = ['jan', 'fev', 'mar', 'avr', 'mai', 'juin', 'juil', 'aou', 'sep', 'oct', 'nov', 'dec']
/** « 24 Décembre », « 16 Déc. » : l'année manque, c'est celle qui met la date au plus près d'aujourd'hui. */
export function nearestFrenchDay(text = '', now = Date.now()) {
  const [, day, name] = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/(\d{1,2})\s+([a-z]{3,})/) || []
  const month = MONTHS.findIndex((prefix) => name?.startsWith(prefix))
  if (month < 0) return null
  const year = new Date(now).getUTCFullYear()
  return isoDay([year - 1, year, year + 1].map((value) => Date.UTC(value, month, Number(day))).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0])
}

// Une carte par offre. `read` rend { path, title, … } ; une carte sans lien ou sans titre est ignorée.
const cards = (selector, read) => (html, base) => {
  const $ = loadPage(html)
  return $(selector).map((_, node) => {
    const { path, ...fields } = read($(node), $)
    return path && fields.title ? { ...fields, url: new URL(path, base).href } : null
  }).get()
}
const english = (xml, base, country) => parseEnglishFeed(xml, { source: '', country, prefix: '' })
const jobberman = (html, base, country) => parseJobbermanList(html, { country, base })

// Thème WordPress commun à deux sites : la date de fin est dans « job-date__closing ».
const nooCards = cards('article.noo_job', (card) => {
  const link = card.find('.loop-item-title a').first()
  const [title, company = ''] = clean(link.text()).split(/\s+[–-]\s+(?=[^–-]+$)/)
  const recruit = splitRecruitTitle(title)
  return {
    path: link.attr('href'), title: recruit.title, company: clean(card.find('.job-company').first().text()) || recruit.company || company,
    city: clean(card.find('.job-location em').first().text()).split(',')[0], contractType: contractFromText(card.find('.job-type').first().text()),
    publishedAt: isoDay(Date.parse(card.find('time[datetime]').attr('datetime'))), expiresAt: englishDay(card.find('.job-date__closing').text())
  }
})

const novojob = cards('.bloc-right', (card) => {
  const row = (icon) => clean(card.find(`.${icon}`).first().parent().text())
  return {
    path: card.find('a[href*="/offre-d-emploi/"]').attr('href'), title: clean(card.find('h2').first().text()), company: clean(card.find('h6').first().text()),
    city: row('fa-map-marker').split(',')[0], publishedAt: nearestFrenchDay(row('fa-clock-o'))
  }
})

/** Chaque ligne : nom interne, pays, adresse, lecture de la page. */
export const COUNTRY_SITES = [
  ['MyJobMag Kenya', 'Kenya', 'https://www.myjobmag.co.ke/jobsxml.xml', english],
  ['MyJobMag Afrique du Sud', 'Afrique du Sud', 'https://www.myjobmag.co.za/jobsxml.xml', english],
  ['Jobzilla', 'Nigeria', 'https://www.jobzilla.ng/feed', english],
  ['JobWeb Ghana', 'Ghana', 'https://jobwebghana.com/feed/', english],
  ['JobWeb Kenya', 'Kenya', 'https://jobwebkenya.com/feed/', english],
  ['JobWeb Uganda', 'Ouganda', 'https://jobwebuganda.com/feed/', english],
  ['JobWeb Zambia', 'Zambie', 'https://jobwebzambia.com/feed/', english],
  ['BrighterMonday Kenya', 'Kenya', 'https://www.brightermonday.co.ke/jobs', jobberman],
  ['BrighterMonday Uganda', 'Ouganda', 'https://www.brightermonday.co.ug/jobs', jobberman],
  ['Novojob Côte d’Ivoire', 'Côte d\'Ivoire', 'https://www.novojob.com/cote-d-ivoire/offres-d-emploi', novojob],
  ['Concoursn', 'Sénégal', 'https://concoursn.com/feed/', (xml) => rssItems(xml).filter((item) => item.categories.some((name) => /^recrutements?/i.test(name)) && /\brecrute\b/i.test(item.title))
    .map((item) => ({ url: item.url, ...splitRecruitTitle(item.title), contractType: contractFromText(item.title), description: item.text, publishedAt: item.date }))],
  ['Senjob', 'Sénégal', 'https://senjob.com/sn/offres-d-emploi.php', cards('tr:has(a[href*="/jobseekers/"])', (row) => {
    const cell = (icon) => clean(row.find(`.${icon}`).first().parent().text()).replace(/^(Publié|Expire)\s*:\s*/, '')
    const link = row.find('a[href*="/jobseekers/"]').first()
    return { path: link.attr('href'), title: clean(link.text()), city: cell('glyphicon-map-marker'), publishedAt: nearestFrenchDay(cell('glyphicon-calendar')), expiresAt: nearestFrenchDay(cell('glyphicon-time')) }
  })],
  ['DreamJob', 'Maroc', 'https://www.dreamjob.ma/feed/', (xml) => rssItems(xml).filter((item) => /\brecrute\b/i.test(item.title))
    .map((item) => ({ url: item.url, ...splitRecruitTitle(item.title.replace(/^[^:]{3,60}:\s+/, '')), description: item.text, publishedAt: item.date }))],
  ['Tanitjobs', 'Tunisie', 'https://www.tanitjobs.com/jobs/', cards('.sj-job-card', (card) => ({
    path: card.find('.sj-card-title a').attr('href'), title: clean(card.find('.sj-card-title').text()).split(' | ')[0], company: clean(card.find('.sj-card-company a').text()),
    city: clean(card.find('.sj-loc').text()).split(',')[0], contractType: clean(card.find('.sj-type').first().text()).toUpperCase(),
    description: clean(card.find('.sj-card-desc').text()), publishedAt: parseFrenchDate(card.find('.sj-card-date').text())
  }))],
  ['Farojob', 'Tunisie', 'https://www.farojob.net/', nooCards],
  ['Emploitic', 'Algérie', 'https://emploitic.com/offres-d-emploi', cards('li:has(a[href*="/offres-d-emploi/"] h2)', (card, $) => {
    const link = card.find('a').first()
    const [city = '', day = ''] = link.children('div').eq(1).children('div').map((_, node) => clean($(node).text())).get()
    return { path: link.attr('href'), title: clean(link.find('h2').text()), company: clean(link.find('h2').next('p').text()), city: clean(city.split(',').at(-2) || city), publishedAt: nearestFrenchDay(day), description: htmlToText(link.children('div').eq(2).text()) }
  })],
  ['GoZambia', 'Zambie', 'https://gozambiajobs.com/jobs', cards('.job-details', (card) => ({
    path: card.find('a.job-details-link').attr('href'), title: clean(card.find('h3').text()), company: clean(card.find('a[href^="/companies/"]').first().text()),
    city: clean(card.find('a[href^="/jobs/in-"]').first().text()), publishedAt: postedAgoToDate(clean(card.text()).match(/\d+ ?(?:min|h|hour|day|week|month|d|w)\w* ago/)?.[0].replace(/(\d+) ?(?:min|h)\w*/, '1 hour').replace(/(\d+) ?d\w*/, '$1 day').replace(/(\d+) ?w\w*/, '$1 week'))
  }))],
  ['iHarare Jobs', 'Zimbabwe', 'https://ihararejobs.com/feed/', (xml) => {
    const $ = loadPage(xml, { xmlMode: true })
    return $('item').map((_, item) => {
      const [title, expiresAt = null] = clean($(item).find('title').text()).split(' - Expiry Date: ')
      const text = htmlToText($(item).find('description').text()).replace(/\.*\s*vacancymail\.co\.za$/i, '…')
      return { url: clean($(item).find('link').text()), title, expiresAt, city: text.match(/Location: ([^,\n]{2,40})/)?.[1] || '', description: text }
    }).get()
  }],
  ['Vacancy Mail', 'Zimbabwe', 'https://vacancymail.co.zw/jobs/', cards('a.job-listing', (card, $) => {
    const facts = card.find('li').map((_, node) => clean($(node).text())).get()
    const posted = facts.find((fact) => fact.startsWith('Posted')) || ''
    return {
      path: card.attr('href'), title: clean(card.find('h3').text()), company: clean(card.find('h4').text()), description: clean(card.find('p').text()), city: facts[0],
      contractType: contractFromText(facts.join(' ')), publishedAt: postedAgoToDate(posted && `${posted.split(',')[0]} ago`), expiresAt: englishDay(facts.find((fact) => fact.startsWith('Expires')))
    }
  })],
  ['Jobs Zimbabwe', 'Zimbabwe', 'https://jobszimbabwe.co.zw/', nooCards],
  ['Ango Emprego', 'Angola', 'https://angoemprego.com/', cards('li.job_listing', (card) => ({
    path: card.find('a[href*="/vagas/"]').first().attr('href'), title: clean(card.find('h3').first().text()), company: clean(card.find('.company').first().text()),
    city: clean(card.find('.location').first().text()), publishedAt: card.find('time').attr('datetime')
  }))],
  ['MyJob', 'Maurice', 'https://myjob.mu/jobs', cards('article:has(h3 a[href^="/job/"])', (card, $) => {
    const facts = card.find('li').map((_, node) => clean($(node).text())).get()
    const link = card.find('h3 a').first()
    return {
      path: link.attr('href'), title: clean(link.text()), company: clean(card.find('p').first().text()), city: facts[0], contractType: contractFromText(card.find('span').first().text()),
      publishedAt: englishDay(facts.find((fact) => fact.startsWith('Posted'))), expiresAt: parseFrenchDate(facts.find((fact) => fact.startsWith('Closing')))
    }
  })]
].map(([name, country, url, parse]) => ({ name, country, url, parse }))

/** Offres récentes d'une page, au format commun. */
export function readCountrySite({ name, country, url, parse }, page) {
  const since = isoDay(Date.now() - RECENT_DAYS * 86400000)
  const code = name.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase()
  const recent = parse(page, url, country)
    .filter((item) => (item.publishedAt ? item.publishedAt >= since : item.expiresAt))
    .map((item) => {
      const city = item.city || country
      return offer({
        ...item, id: `${code}_${item.url.replace(/\/$/, '').split('/').slice(-2).join('_').replace(/[^\w-]+/g, '_').slice(0, 110)}`,
        source: name, country, city: city.charAt(0).toUpperCase() + city.slice(1), description: (item.description || '').slice(0, MAX_TEXT)
      })
    })
  // Senjob montre deux fois ses annonces mises en avant.
  const seen = new Set()
  return recent.filter(({ id }) => !seen.has(id) && seen.add(id)).slice(0, MAX_PER_SITE)
}

export const listCountrySite = async (site) => readCountrySite(site, await fetchText(site.url, { accept: 'text/html,application/xhtml+xml,application/rss+xml,application/xml' }))
