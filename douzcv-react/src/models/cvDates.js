const MONTH_ROOTS = ['jan', 'fev', 'mar', 'avr', 'mai', 'juin', 'juil', 'aou', 'sep', 'oct', 'nov', 'dec']
const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Lit une date de CV (« janv 2023 », « 03/2023 », « 2023 »…) : { year, month } (mois de 0 à 11), null si absent.
export function parseCvDate(value) {
  const text = normalize(value)
  const year = Number(text.match(/(19|20)\d{2}/)?.[0]) || null
  let month = null
  const numeric = text.match(/\b(0?[1-9]|1[0-2])[/.-](19|20)\d{2}/)
  if (numeric) month = Number(numeric[1]) - 1
  else {
    // « juil » et « juin » avant « jan » : on teste les racines les plus longues d'abord.
    const order = MONTH_ROOTS.map((root, index) => ({ root, index })).sort((a, b) => b.root.length - a.root.length)
    month = order.find(({ root }) => new RegExp(`\\b${root}`).test(text))?.index ?? null
  }
  return { year, month }
}

/** Années d'expérience d'un CV ; deux postes tenus en même temps ne comptent qu'une fois. */
export function yearsOfExperience(experiences = [], now = new Date()) {
  const today = now.getFullYear() * 12 + now.getMonth()
  const toMonths = ({ year, month }) => (year ? year * 12 + (month ?? 0) : null)
  const periods = experiences.map(({ startDate, endDate }) => {
    const start = toMonths(parseCvDate(startDate))
    const ongoing = /present|aujourd|actuel|en cours|current/.test(normalize(endDate))
    return [start, ongoing ? today : Math.min(today, toMonths(parseCvDate(endDate)) ?? 0)]
  }).filter(([start, end]) => start && end > start).sort((a, b) => a[0] - b[0])
  let months = 0
  let covered = 0
  for (const [start, end] of periods) {
    months += Math.max(0, end - Math.max(start, covered))
    covered = Math.max(covered, end)
  }
  return Math.min(60, Math.floor(months / 12))
}
