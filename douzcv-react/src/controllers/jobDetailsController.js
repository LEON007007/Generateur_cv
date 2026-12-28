/**
 * Détails d'une offre d'emploi tirés de sa description (texte libre des sites d'annonces) :
 * années d'expérience, niveau d'études, nombre de postes, missions, profil recherché et conditions d'un stage.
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

// ─── Stages ───────────────────────────────────────────────────────────────────

// Titre ou type de contrat seulement : dans le texte, « stage » parle presque toujours d'autre chose (« Lire aussi : stages… », « seed stage »).
const INTERNSHIP = /(?<![\p{L}-])(?:stages?(?!\s+(?:manager|technician|hand))|stagiaires?|interns?|internships?|trainees?|alternances?|alternant(?:e|s|es)?)(?![\p{L}])/iu
export const isInternship = (job = {}) => INTERNSHIP.test(`${job.title || ''} ${job.contractType || ''}`.replace(/\b(?:early|late|growth|seed)[\s-]stage/gi, ''))

const INTERNSHIP_KINDS = [
  [/acad[ée]mi/i, 'Académique'],
  [/profession+el/i, 'Professionnel'],
  [/pr[ée][\s-]?emploi/i, 'Pré-emploi'],
  [/qualification/i, 'Qualification'],
  [/perfectionnement/i, 'Perfectionnement'],
  [/fin\s+d['’][ée]tudes/i, 'Fin d’études'],
  [/immersion/i, 'Immersion'],
  [/altern/i, 'Alternance']
]
const ENGLISH_NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, nine: 9, twelve: 12 }
const N = '(\\d{1,2}|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|one|two|three|four|five|nine|twelve)'
const UNIT = '(mois|semaines?|ans?|months?|weeks?|years?)(?!\\p{L})(?!\\s+(?:minimum\\s+)?(?:d[\'’]\\s*exp|of\\s+(?:\\w+\\s+)?exp))'
const SPAN = `${N}(?:\\s*(?:à|-|–|ou|to|or)\\s*${N})?[\\s-]*${UNIT}`
const DURATIONS = [`(?:dur[ée]e|duration|p[ée]riode|period)[^\\n\\d.]{0,40}?(?<!\\p{L})${SPAN}`, `(?:stages?|internships?|contrat|convention|alternance)[^\\n\\d.]{0,40}?(?<!\\p{L})${SPAN}`, `(?<!\\p{L})${SPAN}\\s+(?:\\p{L}+\\s+){0,2}(?:internship|stage)`]
  .map((source) => new RegExp(source, 'iu'))

const wordToNumber = (value) => (value ? toNumber(value) ?? (value.toLowerCase() === 'douze' ? 12 : ENGLISH_NUMBERS[value.toLowerCase()]) : null)

/** « Durée : 3 mois », « stage de six (06) mois », « 3 to 6-month internship » → « 3 mois », « 3 à 6 mois » ou ''. */
function internshipDuration(text) {
  const source = text.replace(/\s*\(\s*0?\d{1,2}\s*\)/g, '')
  const [, first, last, unit] = DURATIONS.map((pattern) => source.match(pattern)).find(Boolean) || []
  const min = wordToNumber(first)
  if (!min) return ''
  const max = wordToNumber(last)
  const count = max > min ? max : min
  const label = /^(?:mois|month)/i.test(unit) ? 'mois' : /^(?:semaine|week)/i.test(unit) ? `semaine${count > 1 ? 's' : ''}` : `an${count > 1 ? 's' : ''}`
  return `${max > min ? `${min} à ${max}` : min} ${label}`
}

const CURRENCY = 'F\\s*\\.?\\s*CFA|francs?\\s*CFA|XAF|XOF|CFA|euros?|EUR|€|USD|US\\$|\\$|KES|KSh|NGN|naira|₦|MAD|DHS?|TND|DT|DZD|DA|GHS|ZAR|ZMW|UGX|CDF|MUR'
const FIGURE = '\\d{1,3}(?:[\\s.,\\u00a0\\u202f]\\d{3})+|\\d{2,7}'
const AMOUNT = new RegExp(`(?:(?:jusqu['’]à|à\\s+partir\\s+de|environ|up\\s+to)\\s+)?(?:(?:${CURRENCY})\\s*(?:${FIGURE})|(?:(?:${FIGURE})\\s*(?:à|-|–|et|to)\\s*)?(?:${FIGURE})\\s*(?:${CURRENCY}))(?!\\p{L})`, 'iu')
const PAY = /r[ée]mun[ée]r|gratification|indemnit|indemnis|salaire|remuneration|stipend|allowance|salary|\bpaid\s+(?:internship|intern|position|placement)|internship\s+is\s+paid/i
const UNPAID = /non[\s-]+(?:r[ée]mun[ée]r|pay[ée]e?s?\b|indemnis|gratifi|paid)|(?:sans|aucune?|ni|pas)\s+(?:de\s+|d['’]\s*)?(?:r[ée]mun[ée]r|indemni|gratifi|salaire)|\bpas\b[^.\n]{0,20}\br[ée]mun[ée]r|\bunpaid\b|\bb[ée]n[ée]vol|no\s+(?:salary|stipend|allowance)/i
const FREQUENCIES = [[/mensuel|par\s+mois|\/\s*mois|month/i, 'par mois'], [/par\s+semaine|hebdo|week/i, 'par semaine'], [/par\s+jour|journali|\/\s*jour|daily|per\s+day/i, 'par jour']]

/** Rémunération écrite dans l'annonce → { paid: true | false | null, amount: '100 000 F CFA par mois' }. paid null : l'annonce n'en parle pas. */
function internshipPay(text) {
  const lines = text.split('\n').filter((line) => PAY.test(line) || UNPAID.test(line))
  if (lines.some((line) => UNPAID.test(line))) return { paid: false, amount: '' }
  if (!lines.length) return { paid: null, amount: '' }
  const priced = lines.find((line) => AMOUNT.test(line))
  if (priced) {
    const figure = clean(priced.match(AMOUNT)[0])
    const often = FREQUENCIES.find(([pattern]) => pattern.test(priced))?.[1]
    return { paid: true, amount: often ? `${figure} ${often}` : figure }
  }
  // « Indemnité : selon la grille interne » : les mots de l'annonce valent mieux qu'un « oui ».
  const [, words = ''] = lines.map((line) => line.match(/(?:r[ée]mun[ée]ration|gratification|indemnit[ée]s?|salaire|stipend|allowance|salary)[^:\n]{0,20}:\s*([^\n]{4,70})$/i)).find(Boolean) || []
  return { paid: true, amount: clean(words).replace(/[.;,]$/, '').replace(/^\p{Lu}(?=\p{Ll})/u, (first) => first.toLowerCase()) }
}

const START_DAY = '(?:\\d{1,2}(?:er)?\\s+)?(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre|january|february|march|april|may|june|july|august|september|october|november|december)\\s+20\\d\\d|\\d{1,2}[/.-]\\d{1,2}[/.-]20\\d\\d|imm[ée]diate?(?:ment)?|d[èe]s que possible|as soon as possible'
const START = new RegExp(`(?:d[ée]but|d[ée]marrage|prise\\s+de\\s+(?:fonctions?|poste|service)|start(?:ing)?(?:\\s+date)?)(?!\\p{L})[^\\n\\d]{0,25}?(${START_DAY})(?!\\p{L})`, 'iu')

/**
 * Ce qu'une annonce de stage dit d'utile, ou null si ce n'est pas un stage. Rien n'est deviné : ce qui n'est pas écrit reste vide.
 * isList : article qui regroupe plusieurs stages, dont les montants et les durées ne valent que pour l'un d'eux.
 */
export function extractInternship(job = {}) {
  if (!isInternship(job)) return null
  const title = String(job.title || '')
  const text = `${title}\n${job.description || ''}`
  const nothing = { isList: false, kind: '', paid: null, amount: '', duration: '', start: '', rhythm: '', hiring: false, certificate: false }
  if (/toutes les offres|offres disponibles|liste des|différents profils/i.test(title)) return { ...nothing, isList: true }
  const kindsIn = (value) => INTERNSHIP_KINDS.filter(([pattern]) => pattern.test(value)).map(([, label]) => label)
  const near = [...text.matchAll(/(?:stages?|stagiaires?)\s+(?:de\s+|en\s+|d['’])?([^\s,.;:()]+(?:[\s-](?:emploi|d['’][ée]tudes))?)/gi)].map(([, word]) => word).join(' ')
  const kinds = kindsIn(`${title} ${job.contractType || ''}`)
  return {
    ...nothing,
    kind: (kinds.length ? kinds : kindsIn(near).slice(0, 2)).join(', '),
    ...internshipPay(text),
    duration: internshipDuration(text),
    start: clean(text.match(START)?.[1] || '').replace(/^(?:imm|d[èe]s|as soon).*/i, 'Dès que possible'),
    rhythm: /temps\s+plein|full[\s-]?time/i.test(text) ? 'Temps plein' : /temps\s+partiel|part[\s-]?time|mi-temps/i.test(text) ? 'Temps partiel' : '',
    hiring: /(?:possibilit[ée]|opportunit[ée]|perspective)s?[^.\n]{0,30}(?:embauche|recrutement|emploi|int[ée]gration)|pr[ée][\s-]?embauche|embauche\s+(?:possible|à la cl[ée])/i.test(text),
    certificate: /(?:attestation|certificat|certificate)\s+(?:de\s+(?:fin\s+de\s+)?stage|of\s+internship|of\s+completion)|internship\s+(?:completion\s+)?certificate/i.test(text)
  }
}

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
    summary,
    internship: extractInternship(job)
  }
}
