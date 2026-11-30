/** Lecture des dates écrites en français par les sites d'emploi. */

const MONTHS = {
  janvier: 1, fevrier: 2, février: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7,
  aout: 8, août: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12, décembre: 12,
  janv: 1, fevr: 2, févr: 2, avr: 4, juil: 7, sept: 9, oct: 10, nov: 11, dec: 12, déc: 12
}

const monthNumber = (word = '') => MONTHS[word.toLowerCase().replace(/\.$/, '')] || null

/** Date UTC à midi (évite les décalages de fuseau sur les dates sans heure). */
function middayUtc(year, month, day) {
  if (!year || !month || !day) return null
  const date = new Date(Date.UTC(year, month - 1, day, 12))
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null
}

/** « 26 Novembre 2026 », « 26-11-2026 », « 26/11/26 » → Date, sinon null. */
export function parseFrenchDate(text = '') {
  const value = String(text).trim()

  let match = value.match(/(\d{1,2})\s*(?:er)?\s+([A-Za-zéèûôÉÛ.]+)\s+(\d{4})/)
  if (match && monthNumber(match[2])) {
    return middayUtc(Number(match[3]), monthNumber(match[2]), Number(match[1]))
  }

  match = value.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/)
  if (match) {
    const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3])
    return middayUtc(year, Number(match[2]), Number(match[1]))
  }

  return null
}

/**
 * Comme parseFrenchDate, mais accepte aussi une date sans année (« avant le 12 décembre ») :
 * l'année retenue est celle qui place la date après `reference`.
 */
export function parseFrenchDateNear(text, reference = new Date()) {
  const full = parseFrenchDate(text)
  if (full) return full

  const match = String(text).match(/(\d{1,2})\s*(?:er)?\s+([A-Za-zéèûôÉÛ.]+)|(\d{1,2})[/.-](\d{1,2})(?![/.-]\d)/)
  if (!match) return null
  const day = Number(match[1] || match[3])
  const month = match[2] ? monthNumber(match[2]) : Number(match[4])
  if (!month) return null

  const year = reference.getUTCFullYear()
  const sameYear = middayUtc(year, month, day)
  if (!sameYear) return null
  // Une date limite déjà dépassée de plus d'un mois appartient à l'année suivante.
  return sameYear.getTime() < reference.getTime() - 31 * 86400000 ? middayUtc(year + 1, month, day) : sameYear
}

/** Convertit une valeur de date quelconque (RSS, ISO…) en ISO, ou null. */
export function toIsoDate(value) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}
