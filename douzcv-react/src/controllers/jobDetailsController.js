/**
 * Détails d'une offre d'emploi tirés de sa description (texte libre des sites d'annonces) :
 * années d'expérience, niveau d'études, nombre de postes, missions et profil recherché.
 * Tout est facultatif : un élément introuvable n'est simplement pas affiché.
 */

const NUMBER_WORDS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15 }
const toNumber = (value) => (/^\d+$/.test(value) ? Number(value) : NUMBER_WORDS[value?.toLowerCase()])
const clean = (value = '') => value.replace(/\s+/g, ' ').trim()

/** « 3 ans », « 2 à 5 ans », « au moins deux (02) ans » … → { min, max, label } ou null. */
export function extractExperience(text = '') {
  const source = text.replace(/\((\d+)\)/g, ' ').replace(/\s+/g, ' ')
  const number = '(\\d{1,2}|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze)'
  const patterns = [
    // « 3 à 5 ans d'expérience », « 2-3 ans d'expérience »
    new RegExp(`${number}\\s*(?:à|a|-|–)\\s*${number}\\s*ans?\\s+(?:d['’]\\s*)?(?:exp[ée]rience|minimum|au moins)`, 'i'),
    // « 3 ans d'expérience », « 5 années d'expérience »
    new RegExp(`${number}\\s*(?:ans?|ann[ée]es?)\\s+(?:minimum\\s+)?(?:d['’]\\s*)?(?:exp[ée]rience|pratique)`, 'i'),
    // « expérience de 3 ans », « expérience minimale de deux ans », « expérience d'au moins 2 ans »
    new RegExp(`exp[ée]rience(?:\\s+professionnelle)?(?:\\s+(?:minimale|minimum|confirm[ée]e|significative|pertinente|av[ée]r[ée]e|probante))?\\s+(?:d['’]\\s*au\\s+moins|de\\s+(?:au\\s+moins\\s+)?|d['’]\\s*)?${number}(?:\\s*(?:à|-|–)\\s*${number})?\\s*(?:ans?|ann[ée]es?)`, 'i'),
    // « minimum 3 ans », « au moins 2 ans » (proche du mot expérience)
    new RegExp(`(?:minimum|au\\s+moins)\\s+${number}\\s*(?:ans?|ann[ée]es?)`, 'i'),
    // anglais : « 3 years of experience », « 3+ years »
    new RegExp(`(\\d{1,2})\\s*\\+?\\s*years?(?:\\s+of)?\\s+(?:relevant\\s+)?experience`, 'i')
  ]

  for (const pattern of patterns) {
    const match = source.match(pattern)
    if (!match) continue
    const values = match.slice(1).map(toNumber).filter((value) => Number.isFinite(value))
    if (!values.length || values[0] > 40) continue
    const [min, max] = values
    if (max && max > min) return { min, max, label: `${min} à ${max} ans` }
    return { min, max: null, label: `${min} an${min > 1 ? 's' : ''} minimum` }
  }
  if (/\b(?:d[ée]butant|sans exp[ée]rience|premi[eè]re exp[ée]rience|junior)\b/i.test(source)) {
    return { min: 0, max: null, label: 'Débutant accepté' }
  }
  return null
}

/** « Bac+3 », « Licence », « Master », « BTS » … → libellé ou null. */
export function extractEducation(text = '') {
  const bac = text.match(/bac\s*\+\s*(\d)/i)
  if (bac) return `Bac+${bac[1]}`
  const levels = [
    [/doctorat|ph\.?\s?d/i, 'Doctorat'],
    [/master|ing[ée]nieur|bac\s*\+\s*5/i, 'Master / Ingénieur (Bac+5)'],
    [/licence|bachelor/i, 'Licence (Bac+3)'],
    [/\bbts\b|\bdut\b|\bhnd\b|dipl[ôo]me sup[ée]rieur/i, 'BTS / DUT / HND (Bac+2)'],
    [/\bbaccalaur[ée]at\b|\bbac\b|\bgce a[\s-]?level/i, 'Baccalauréat'],
    [/\bcap\b|\bbepc\b|\bprobatoire\b/i, 'CAP / BEPC / Probatoire']
  ]
  return levels.find(([pattern]) => pattern.test(text))?.[1] || null
}

/** « 03 postes », « recrute 5 commerciaux » → nombre ou null. */
export function extractPositions(text = '') {
  const match = text.match(/\b(\d{1,3})\s*(?:postes?|places?|personnes?)\b/i)
    || text.match(/recrute(?:nt)?\s+(\d{1,3})\s+\p{L}/iu)
  const count = match ? Number(match[1]) : null
  return count && count > 1 && count < 500 ? count : null
}

// Découpe une section (« Missions », « Profil »…) en puces lisibles.
function sectionItems(text, headings, stopHeadings) {
  const start = new RegExp(`(?:^|\\n|\\.|:)\\s*(?:${headings})[^\\n:]{0,40}[:\\n]`, 'i')
  const match = text.match(start)
  if (!match) return []
  const rest = text.slice(match.index + match[0].length)
  const stop = rest.search(new RegExp(`(?:^|\\n)\\s*(?:${stopHeadings})[^\\n:]{0,40}[:\\n]`, 'i'))
  const block = (stop > 0 ? rest.slice(0, stop) : rest).slice(0, 1600)
  return block
    .split(/\n|•|·|▪|►|➢|✓|;|\s-\s|\s\*\s/)
    .map((line) => clean(line.replace(/^[-–*\d.)]+\s*/, '')))
    .filter((line) => line.length > 3 && !isSubheading(line))
    .slice(0, 7)
}

// Sous-titres de l'annonce (« Principales responsabilités », « Formation académique »…) : pas des puces.
const SUBHEADING_WORDS = /^(?:principales?\s+)?(?:responsabilit[ée]s|missions?|t[âa]ches|crit[èe]res(?:\s+d['’][ée]valuation)?|exigences(?:\s+et\s+qualifications(?:\s+attendues)?)?|qualifications(?:\s+requises|\s+attendues)?|formation(?:\s+acad[ée]mique)?|exp[ée]rience(?:\s+professionnelle)?|comp[ée]tences(?:\s+(?:requises|techniques|comportementales))?|profil(?:\s+recherch[ée])?|savoir[-\s](?:faire|[êe]tre)|aptitudes|atouts|langues?)\s*:?$/i
const isSubheading = (line) => line.length < 50 && SUBHEADING_WORDS.test(line)

const MISSION_HEADINGS = 'missions?(?:\\s+principales)?|t[âa]ches|responsabilit[ée]s|activit[ée]s|description\\s+du\\s+poste|objectifs?|r[ôo]le'
const PROFILE_HEADINGS = 'profil(?:\\s+recherch[ée])?|qualifications?|comp[ée]tences(?:\\s+requises)?|exigences|crit[èe]res|conditions?\\s+d[\'’]acc[èe]s'
const OTHER_HEADINGS = 'dossier|pi[èe]ces|candidature|comment\\s+postuler|avantages|r[ée]mun[ée]ration|salaire|date\\s+limite|contact'

/** Toutes les informations utiles d'une offre, pour la fenêtre « Voir les détails ». */
export function extractJobDetails(job = {}) {
  const description = String(job.description || '')
  const text = `${job.title || ''}\n${description}`
  const missions = sectionItems(description, MISSION_HEADINGS, `${PROFILE_HEADINGS}|${OTHER_HEADINGS}`)
  const profile = sectionItems(description, PROFILE_HEADINGS, `${MISSION_HEADINGS}|${OTHER_HEADINGS}`)
  // Résumé du début de l'annonce (beaucoup d'annonces n'ont pas de rubriques).
  const flat = clean(description)
  const summary = flat.length > 420 ? `${flat.slice(0, 420).replace(/\s+\S*$/, '')}…` : flat
  return {
    experience: extractExperience(text),
    education: extractEducation(text),
    positions: extractPositions(text),
    missions,
    profile,
    summary
  }
}
