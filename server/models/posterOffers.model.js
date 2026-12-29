import { englishDay, nearestFrenchDay } from './jobSourcesPays.model.js'
import { parseFrenchDate } from './jobSourcesAfrica.model.js'

// Offres de l'affiche du jour (chaîne WhatsApp) : un vrai poste, encore ouvert, avec une date limite.
const DAY = 24 * 60 * 60 * 1000
export const POSTER_RECENT_DAYS = 10
const MAX_CHOICES = 40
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

export function posterOffers(rows, now = Date.now()) {
  // Deux jours de marge : la personne qui lit l'affiche demain a encore le temps de postuler.
  const soonest = iso(now + 2 * DAY)
  const seen = new Set()
  const perCompany = new Map()
  return rows
    .filter((row) => /^[^a-zà-ÿ]/.test(row.title)) // un titre qui commence en minuscule est un titre coupé
    .map((row) => ({ id: row.id, title: posterTitle(row.title), company: row.company, city: row.city, url: row.url, deadline: deadlineOf(row, now), from: (row.company || row.source || '').toLowerCase() }))
    .filter((offer) => {
      const key = `${offer.title}|${offer.from}`.toLowerCase()
      if (!offer.title || offer.title.length > MAX_TITLE || VAGUE.test(offer.title) || !offer.deadline || offer.deadline < soonest || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map(({ from, ...offer }) => {
      const rank = perCompany.get(from) || 0
      perCompany.set(from, rank + 1)
      return { offer, rank }
    })
    .sort((a, b) => a.rank - b.rank) // une offre par entreprise d'abord, les autres ensuite
    .slice(0, MAX_CHOICES)
    .map(({ offer }) => offer)
}
