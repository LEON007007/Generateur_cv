import { createHash } from 'node:crypto'
import * as cheerio from 'cheerio'

/** Convertit un fragment HTML en texte lisible (sauts de ligne conservés). */
export function htmlToText(html = '') {
  if (!html) return ''
  const $ = cheerio.load(`<div id="root">${html}</div>`)
  $('script, style, noscript, iframe').remove()
  $('br').replaceWith('\n')
  $('p, div, li, h1, h2, h3, h4, h5, h6, tr').each((_, element) => {
    $(element).append('\n')
  })
  return $('#root')
    .text()
    .replace(/ /g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
}

/** Décode les entités HTML d'un texte court (titres de flux RSS). */
export function decodeEntities(text = '') {
  return cheerio.load(`<p>${text}</p>`)('p').text().trim()
}

/** Minuscules sans accents ni ponctuation, pour comparer et dédoublonner. */
export function normalizeForMatch(text = '') {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Identifiant court et stable à partir d'une chaîne. */
export function shortHash(value) {
  return createHash('sha1').update(String(value)).digest('hex').slice(0, 16)
}

const KNOWN_CITIES = [
  'Douala', 'Yaoundé', 'Bafoussam', 'Garoua', 'Maroua', 'Bamenda', 'Kribi', 'Limbé', 'Buea',
  'Ngaoundéré', 'Bertoua', 'Ebolowa', 'Edéa', 'Nkongsamba', 'Dschang', 'Kumba', 'Foumban', 'Mbalmayo'
]

/** Trouve la première ville camerounaise connue citée dans un texte. */
export function detectCity(...texts) {
  const haystack = normalizeForMatch(texts.filter(Boolean).join(' '))
  if (!haystack) return ''
  const found = KNOWN_CITIES.find((city) => new RegExp(`\\b${normalizeForMatch(city)}\\b`).test(haystack))
  if (found) return found
  if (/\b(teletravail|remote|a distance)\b/.test(haystack)) return 'Télétravail'
  return ''
}
