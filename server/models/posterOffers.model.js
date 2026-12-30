import { normalizeText } from '../../douzcv-react/src/controllers/jobMatchController.js'
import { isSmallJob } from '../../douzcv-react/src/controllers/smallJobs.js'
import { englishDay, nearestFrenchDay } from './jobSourcesPays.model.js'
import { parseFrenchDate } from './jobSourcesAfrica.model.js'

// Offres de l'affiche du jour (chaîne WhatsApp) : un vrai poste, encore ouvert, avec une date limite. Un petit boulot n'en donne
// presque jamais : son salaire ou sa date de publication la remplace.
const DAY = 24 * 60 * 60 * 1000
export const POSTER_RECENT_DAYS = 14
const MAX_TITLE = 48
const DEADLINE = /date limite|au plus tard|avant le|deadline|clôture des candidatures/gi
// Articles de blog, listes d'offres et annonces sans poste précis : rien à écrire sur l'affiche.
const VAGUE = /recrutement|recrute|recherche|plusieurs|liste|postes?\b|concours|bourse|loi de|€|202\d/i
const INTRO = /^.*?\b(?:recrute(?:nt)?|recherche(?:nt)?|is hiring|is looking for)\b\s*:?\s*(?:une?\s?\(e\)\s|une?\s|des\s|an?\s)?/i

const iso = (time) => new Date(time).toISOString().slice(0, 10)

/** Date limite la plus proche, entre celle du catalogue et celles écrites dans l'annonce. */
export function deadlineOf({ expires_at: expiresAt, description = '' }, now = Date.now()) {
  const text = description.replace(/(\d)\s?(?:er|ᵉʳ)(?=\s)/g, '$1')
  const written = [...text.matchAll(DEADLINE)].map((match) => {
    const next = text.slice(match.index + match[0].length, match.index + match[0].length + 45)
    return nearestFrenchDay(next, now) || parseFrenchDate(next) || englishDay(next)
  })
  return [expiresAt, ...written].filter(Boolean).sort()[0] || null
}

/** « SUNU recrute : Chargé(e) de clientèle H/F » → « Chargé de clientèle ». */
export function posterTitle(title = '') {
  const short = title.replace(INTRO, '').replace(/\s*\([^)]*\)?/g, '').replace(/\s+[HF]\s?\/\s?[HF]\b/gi, '').replace(/[\s.,:;)–-]+$/, '').replace(/\s+/g, ' ').trim()
  return short.charAt(0).toUpperCase() + short.slice(1)
}

/** « Salaire de base : 65 000 FCFA » → « 65 000 F » ; la plus petite somme d'une fourchette. '' si l'annonce n'en dit rien. */
export function posterPay({ title = '', description = '' }) {
  const amount = String.raw`(\d{2,3}[ .\u00a0\u202f]?\d{3})(?:\s*(?:à|-|–)\s*\d{2,3}[ .\u00a0\u202f]?\d{3})?\s*(?:f\s?cfa|frs?\b|f\b|xaf)`
  const found = title.match(new RegExp(amount, 'i')) || description.match(new RegExp(String.raw`(?:salaire|rémunération|paie)[^\n\d]{0,40}${amount}`, 'i'))
  return found ? `${Number(found[1].replace(/\D/g, '')).toLocaleString('fr-FR').replace(/\s/g, ' ')} F` : ''
}

/** « Ménagère externe – Bonapriso, Douala » → le poste d'un côté, le quartier de l'autre. */
function splitPlace(offer) {
  const [title, ...rest] = offer.title.split(/\s+[–—-]\s+/)
  const where = rest.join(', ')
  const has = (value) => Boolean(value) && normalizeText(where).includes(normalizeText(value))
  // Hors petits boulots, la suite du titre fait souvent partie du poste : elle ne part que si elle dit la ville.
  if (!where || (!offer.small && !has(offer.city))) return offer
  return { ...offer, title, company: has(offer.company) ? '' : offer.company, city: has(offer.city) || !offer.city ? where : `${where}, ${offer.city}` }
}

/**
 * Toutes les offres encore ouvertes. `auto` : assez précise pour être proposée d'office ; les autres se trouvent par la recherche.
 * `small` : petit boulot. `published` et `pay` : écrits sur l'affiche quand l'annonce n'a pas de date limite.
 */
export function posterOffers(rows, now = Date.now()) {
  // Deux jours de marge : la personne qui lit l'affiche demain a encore le temps de postuler.
  const soonest = iso(now + 2 * DAY)
  const seen = new Set()
  const perCompany = new Map()
  return rows
    .filter((row) => /^[^a-zà-ÿ]/.test(row.title)) // un titre qui commence en minuscule est un titre coupé
    .map((row) => {
      const small = isSmallJob(row.title)
      const offer = { id: row.id, title: posterTitle(row.title), company: row.company, city: row.city, url: row.url, deadline: deadlineOf(row, now), published: row.published_at || null, pay: small ? posterPay(row) : '', small }
      return { offer: splitPlace(offer), from: (row.company || row.source || '').toLowerCase() }
    })
    .filter(({ offer, from }) => {
      const key = `${offer.title}|${offer.small ? offer.city : from}`.toLowerCase()
      if (!offer.title || (offer.deadline && offer.deadline < soonest) || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map(({ offer, from }) => {
      const auto = offer.title.length <= MAX_TITLE && !VAGUE.test(offer.title) && Boolean(offer.deadline || offer.small)
      const rank = perCompany.get(from) || 0
      if (auto) perCompany.set(from, rank + 1)
      return { offer: { ...offer, auto }, rank }
    })
    .sort((a, b) => a.rank - b.rank) // une offre par entreprise d'abord, les autres ensuite
    .map(({ offer }) => offer)
}
