/**
 * Extraction des moyens de candidature d'une annonce :
 * e-mail du recruteur, mobile / WhatsApp, lien de candidature et date limite.
 */
import * as cheerio from 'cheerio'
import { parseFrenchDateNear } from './dates.js'

// Adresses des plateformes elles-mêmes (pied de page, contact du site) : jamais celles du recruteur.
const PLATFORM_EMAIL_DOMAINS = [
  'jobinfocamer.com', 'cameroondesks.com', 'blogger.com', 'blogspot.com', 'emploi.cm',
  'remotive.com', 'remotive.io', 'example.com', 'sentry.io', 'wixpress.com'
]

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g

export function extractEmails(text = '') {
  const found = new Set()
  for (const raw of text.match(EMAIL_PATTERN) || []) {
    const email = raw.replace(/\.+$/, '').toLowerCase()
    const domain = email.split('@')[1] || ''
    if (email.startsWith('www.')) continue
    if (PLATFORM_EMAIL_DOMAINS.some((platform) => domain === platform || domain.endsWith(`.${platform}`))) continue
    if (/\.(png|jpe?g|gif|webp|svg)$/.test(email)) continue
    found.add(email)
  }
  return [...found]
}

// Mobile camerounais : 9 chiffres commençant par 6, éventuellement précédés de +237 / 00237.
const MOBILE_PATTERN = /(?:(?:\+|00)\s?237[\s.-]*)?6(?:[\s.-]?\d){8}(?!\d)/g
// Un numéro n'est retenu qu'avec un indicatif ou un mot de contact juste avant
// (évite de confondre « 650 000 000 FCFA » avec un téléphone).
const PHONE_CONTEXT = /(t[ée]l|phone|contact|whats\s?app|wa\b|appel|joindre|num[ée]ro|sms|☎|📞|📱|\+237|00237|237)/i

export function extractMobiles(text = '') {
  const results = []
  const seen = new Set()
  for (const match of text.matchAll(MOBILE_PATTERN)) {
    const raw = match[0]
    const before = text.slice(Math.max(0, match.index - 45), match.index)
    const hasPrefix = /^(\+|00)\s?237/.test(raw)
    if (!hasPrefix && !PHONE_CONTEXT.test(before)) continue

    const digits = raw.replace(/\D/g, '').slice(-9)
    if (!/^6\d{8}$/.test(digits) || seen.has(digits)) continue
    seen.add(digits)

    const around = text.slice(Math.max(0, match.index - 80), match.index + raw.length + 80)
    results.push({ phone: `+237${digits}`, whatsapp: /whats\s?app|wa\.me/i.test(around) })
  }
  return results
}

const DEADLINE_PATTERN = /(date\s+limite(?:\s+(?:de\s+)?(?:d[ée]p[ôo]t|candidature|r[ée]ception|soumission)s?)?|au\s+plus\s+tard\s+le|avant\s+le|jusqu['’]au|d[ée]lai\s+de\s+(?:d[ée]p[ôo]t|rigueur)|cl[ôo]ture(?:\s+des\s+candidatures)?|deadline)\s*[:\-–]?\s*(?:le\s+)?(?:(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+)?([^\n]{0,40})/gi

/** Date limite au format AAAA-MM-JJ, ou null. */
export function extractDeadline(text = '', publishedAt) {
  const reference = publishedAt ? new Date(publishedAt) : new Date()
  for (const match of text.matchAll(DEADLINE_PATTERN)) {
    const date = parseFrenchDateNear(match[2], reference)
    if (!date) continue
    const offsetDays = (date.getTime() - reference.getTime()) / 86400000
    // Une date limite plausible : au plus 1 jour avant la publication, au plus 1 an après.
    if (offsetDays >= -1 && offsetDays <= 365) return date.toISOString().slice(0, 10)
  }
  return null
}

const APPLY_LINK_HINT = /(forms\.gle|docs\.google\.com\/forms|postuler|candidature|apply|recrutement|careers?|carrieres?|jobs?\.|talent|smartrecruiters|workday|lever\.co|greenhouse|bamboohr|taleo)/i
const IGNORED_LINK_HINT = /(facebook\.com\/sharer|twitter\.com\/intent|x\.com\/intent|linkedin\.com\/share|whatsapp:\/\/|mailto:|javascript:|googleusercontent\.com|bp\.blogspot\.com|\.(png|jpe?g|jfif|gif|webp|svg|pdf)([?#]|$))/i

/** Lien de candidature cité dans l'annonce (formulaire, page carrière), hors site source. */
export function extractApplyUrl(html = '', sourceUrl = '') {
  if (!html) return null
  const sourceHost = sourceUrl ? new URL(sourceUrl).host : ''
  const $ = cheerio.load(html)
  const links = $('a[href]').map((_, link) => ($(link).attr('href') || '').trim()).get()
  for (const href of links) {
    if (!/^https?:\/\//i.test(href) || IGNORED_LINK_HINT.test(href)) continue
    let host = ''
    try { host = new URL(href).host } catch { continue }
    if (host === sourceHost) continue
    if (APPLY_LINK_HINT.test(href)) return href
  }
  return null
}

/** Lien WhatsApp direct (wa.me) présent dans l'annonce. */
function extractWaMeNumber(html = '') {
  const match = html.match(/wa\.me\/(?:\+)?(\d{11,13})/i) || html.match(/api\.whatsapp\.com\/send\?phone=(\d{11,13})/i)
  if (!match) return null
  const digits = match[1].slice(-9)
  return /^6\d{8}$/.test(digits) ? `+237${digits}` : null
}

/**
 * @param {{ descriptionText?: string, descriptionHtml?: string, publishedAt?: string, sourceUrl?: string }} offer
 */
export function extractApplication({ descriptionText = '', descriptionHtml = '', publishedAt, sourceUrl } = {}) {
  const emails = extractEmails(`${descriptionText}\n${descriptionHtml.match(/mailto:[^"'\s>]+/gi)?.join(' ') || ''}`)
  const mobiles = extractMobiles(descriptionText)
  const waMe = extractWaMeNumber(descriptionHtml)
  const whatsappMobile = mobiles.find((mobile) => mobile.whatsapp)

  const applyPhone = waMe || whatsappMobile?.phone || mobiles[0]?.phone || null
  const applyWhatsapp = Boolean(waMe || whatsappMobile)
  const applyEmail = emails[0] || null
  const applyUrl = extractApplyUrl(descriptionHtml, sourceUrl)

  return {
    applyEmail,
    applyEmails: emails.slice(0, 5),
    applyPhone,
    applyWhatsapp,
    applyUrl,
    deadline: extractDeadline(descriptionText, publishedAt),
    applyChannel: applyEmail ? 'email' : applyWhatsapp ? 'whatsapp' : 'site'
  }
}
