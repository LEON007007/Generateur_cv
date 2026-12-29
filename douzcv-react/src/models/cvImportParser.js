/**
 * Import de CV : du texte brut (extrait d'un PDF, d'un Word ou d'un .txt) vers les champs de l'éditeur.
 *  - buildImportPrompt / normalizeImportedCv : structuration par l'IA (Gemini), puis contrôle du résultat
 *  - parseResumeText : lecture « simple » par règles, utilisée si l'IA est indisponible
 * Module sans dépendance au navigateur (testable sous Node).
 */
import { LANGUAGE_LEVELS } from './cvSuggestions.js'

const MONTHS = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.']
const MONTH_PATTERNS = [
  /^janv|^jan\b|^january/, /^f[eé]v|^feb/, /^mars|^mar\b|^march/, /^avr|^apr/, /^mai\b|^may/, /^juin|^june?\b/,
  /^juil|^july?\b|^jul\b/, /^ao[uû]|^aug/, /^sept?|^sep\b/, /^oct/, /^nov/, /^d[eé]c|^dec/
]
const PRESENT = 'Présent'
export const MAX_IMPORT_TEXT = 30000

export const strip = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()
const escapeHtml = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const normalizeKey = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

let idSeed = 0
const newId = () => Date.now() * 1000 + (idSeed++ % 1000)

// ─── Dates : « Janv. 2022 », « 2019 », « Présent » (format du calendrier de l'éditeur) ──────
const PRESENT_PATTERN = /^(pr[eé]sent|aujourd'?hui|actuel(lement)?|en cours|ce jour|current|now|today|present)$/i

export function normalizeDate(value) {
  const text = strip(value).replace(/[.,]$/, '')
  if (!text) return ''
  if (PRESENT_PATTERN.test(text)) return PRESENT
  const key = normalizeKey(text)
  const year = key.match(/(19|20)\d{2}/)?.[0]
  if (!year) return text.length <= 20 ? text : ''
  const numeric = key.match(/\b(0?[1-9]|1[0-2])\s*[/.-]\s*(19|20)\d{2}/)
  if (numeric) return `${MONTHS[Number(numeric[1]) - 1]} ${year}`
  const word = key.replace(/(19|20)\d{2}/, '').trim()
  const month = word ? MONTH_PATTERNS.findIndex((pattern) => pattern.test(word)) : -1
  return month >= 0 ? `${MONTHS[month]} ${year}` : year
}

// Niveau de langue ramené à la liste de l'éditeur quand c'est possible.
export function normalizeLanguageLevel(value) {
  const key = normalizeKey(value)
  if (!key) return ''
  if (/matern|natif|native|mother/.test(key)) return 'Langue maternelle'
  if (/biling/.test(key)) return 'Bilingue'
  // Les niveaux européens (A1 → C2) priment sur les mots (« courant (B2) » = B2).
  if (/\bc[12]\b/.test(key)) return 'Courant (C1-C2)'
  if (/\bb2\b/.test(key)) return 'Avancé (B2)'
  if (/\bb1\b/.test(key)) return 'Intermédiaire (B1)'
  if (/\ba[12]\b/.test(key)) return 'Notions (A1-A2)'
  if (/courant|fluent|professionnel/.test(key)) return 'Courant (C1-C2)'
  if (/avance|advanced|upper/.test(key)) return 'Avancé (B2)'
  if (/intermedi/.test(key)) return 'Intermédiaire (B1)'
  if (/notion|debutant|beginner|basic|scolaire|elementaire/.test(key)) return 'Notions (A1-A2)'
  const exact = LANGUAGE_LEVELS.find((level) => normalizeKey(level) === key)
  return exact || strip(value)
}

// Puces → liste HTML (format de l'éditeur de texte riche).
export function bulletsToHtml(lines) {
  const items = (lines || []).map((line) => strip(String(line).replace(/^[•*\-–—▪◦●]\s*/, ''))).filter(Boolean)
  if (!items.length) return ''
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
}

function textToHtml(value) {
  const lines = String(value || '').split(/\n+/).map(strip).filter(Boolean)
  if (!lines.length) return ''
  if (lines.length > 1 && lines.every((line) => /^[•*\-–—▪◦●]/.test(line))) return bulletsToHtml(lines)
  return lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')
}

// ─── Structuration par l'IA ─────────────────────────────────────────────────────────────
export const IMPORT_SYSTEM_INSTRUCTION = `Tu es un assistant qui recopie fidèlement un CV dans un formulaire.
Tu ne réécris rien, tu n'inventes rien, tu ne corriges que les espaces et les coupures de mots dues à l'extraction.
Tu réponds uniquement avec un objet JSON valide.`

/** Forme de la réponse attendue de l'IA, lue par normalizeImportedCv. */
export const CV_JSON = `{
  "personalInfo": { "firstName": "", "lastName": "", "title": "", "email": "", "phone": "", "location": "", "summary": "" },
  "experiences": [ { "title": "", "company": "", "location": "", "startDate": "", "endDate": "", "bullets": [""] } ],
  "education": [ { "degree": "", "school": "", "startDate": "", "endDate": "", "details": "" } ],
  "skills": [""],
  "languages": [ { "name": "", "level": "" } ]
}`

export function buildImportPrompt(rawText) {
  const text = String(rawText || '').slice(0, MAX_IMPORT_TEXT)
  return `Voici le texte brut extrait d'un CV (l'ordre des blocs peut être mélangé : colonnes, barre latérale).
Range chaque information dans le bon champ et réponds avec ce JSON exact :
${CV_JSON}
Règles :
- Recopie les textes mot pour mot, dans la langue du CV. N'invente aucune information : laisse "" ou [] si elle est absente.
- title : l'intitulé du poste ou du métier affiché sous le nom. location : ville (et pays) de la personne.
- summary : le paragraphe de profil / résumé / objectif, en entier.
- experiences : du plus récent au plus ancien. title = intitulé du poste, company = employeur.
  bullets : chaque mission ou réalisation recopiée telle quelle (une puce par élément ; un paragraphe = une puce).
- Dates : "Janv. 2022" (mois abrégés : Janv., Févr., Mars, Avr., Mai, Juin, Juil., Août, Sept., Oct., Nov., Déc.),
  ou seulement "2019" si le mois n'est pas indiqué. Poste ou formation en cours : endDate = "Présent".
- education : diplômes et formations ; ajoute aussi les certifications (degree = nom de la certification).
- skills : compétences techniques et outils, un élément court par compétence (sépare les listes).
- languages : level parmi ${LANGUAGE_LEVELS.map((level) => `"${level}"`).join(', ')} si ça correspond, sinon le niveau écrit.
- Ignore les centres d'intérêt, les références et les mentions comme « CV », « Page 1 ».

Texte du CV :
"""
${text}
"""`
}

const asArray = (value) => (Array.isArray(value) ? value : [])

/** Contrôle et met au format de l'éditeur la réponse JSON de l'IA. Lève une erreur si elle est vide. */
export function normalizeImportedCv(raw) {
  const data = typeof raw === 'string' ? JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')) : raw
  const info = data?.personalInfo || {}
  const personalInfo = {
    firstName: strip(info.firstName),
    lastName: strip(info.lastName),
    title: strip(info.title),
    email: strip(info.email).toLowerCase(),
    phone: strip(info.phone),
    location: strip(info.location),
    summary: textToHtml(info.summary)
  }

  const experiences = asArray(data?.experiences).map((item) => {
    const bullets = asArray(item?.bullets).length ? asArray(item.bullets) : String(item?.description || '').split(/\n+/)
    return {
      id: newId(),
      title: strip(item?.title),
      company: strip(item?.company),
      startDate: normalizeDate(item?.startDate),
      endDate: normalizeDate(item?.endDate),
      description: bulletsToHtml(bullets)
    }
  }).filter((item) => item.title || item.company || item.description)

  const education = asArray(data?.education).map((item) => {
    const endDate = normalizeDate(item?.endDate)
    const startDate = normalizeDate(item?.startDate)
    return {
      id: newId(),
      degree: strip(item?.degree),
      school: strip(item?.school),
      // Une seule date (« 2023 ») : affichée une fois, pas « 2023 – 2023 ».
      startDate: endDate && startDate !== endDate ? startDate : '',
      endDate: endDate || startDate,
      description: textToHtml(item?.details || item?.description)
    }
  }).filter((item) => item.degree || item.school)

  const skills = [...new Set(asArray(data?.skills)
    .flatMap((skill) => String(skill || '').split(/[,;|•]/))
    .map(strip)
    .filter((skill) => skill && skill.length <= 60))]

  const languages = asArray(data?.languages).map((item) => ({
    id: newId(),
    name: strip(item?.name),
    level: normalizeLanguageLevel(item?.level)
  })).filter((item) => item.name && item.name.length <= 40)

  const result = { personalInfo, experiences, education, skills, languages }
  if (!hasContent(result)) throw new Error('L’IA n’a reconnu aucune information dans ce CV.')
  return result
}

export function hasContent({ personalInfo = {}, experiences = [], education = [], skills = [] }) {
  return Boolean(personalInfo.firstName || personalInfo.lastName || personalInfo.email || personalInfo.phone
    || personalInfo.title || personalInfo.summary || experiences.length || education.length || skills.length)
}

// ─── Lecture « simple » par règles (secours sans IA) ────────────────────────────────────
const SECTION_LABELS = {
  summary: /^(profil|r[eé]sum[eé]|[aà] propos|about( me)?|profile|summary|objectif( professionnel)?|pr[eé]sentation)\b/i,
  experience: /^(exp[eé]riences?( professionnelles?)?|parcours professionnel|emplois?|work experience|professional experience|experience)\b/i,
  education: /^(formations?|[eé]ducation|cursus|dipl[oô]mes?|[eé]tudes|education|certifications?)\b/i,
  skills: /^(comp[eé]tences?|skills|expertise|savoir-faire|outils|logiciels|technical skills)\b/i,
  languages: /^(langues?|languages)\b/i,
  // Sections ignorées : elles arrêtent seulement la section précédente.
  other: /^(centres? d['’]int[eé]r[eê]ts?|loisirs|hobbies|int[eé]r[eê]ts|r[eé]f[eé]rences?|contact|coordonn[eé]es|projets?|projects|qualit[eé]s|activit[eé]s)\b/i
}
const BULLET = /^\s*(?:[•*\-–—▪◦●]|\d+[.)])\s+/
const MONTH_WORD = '(?:janv?\\.?|janvier|f[eé]vr?\\.?|f[eé]vrier|mars|avr\\.?|avril|mai|juin|juil\\.?|juillet|ao[uû]t|sept?\\.?|septembre|oct\\.?|octobre|nov\\.?|novembre|d[eé]c\\.?|d[eé]cembre|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
const DATE = `(?:${MONTH_WORD}\\s+)?(?:\\d{1,2}[/.-])?(?:19|20)\\d{2}`
const RANGE = new RegExp(`(${DATE})\\s*(?:[-–—]|à|au|to)\\s*(${DATE}|pr[eé]sent|aujourd'?hui|actuel(?:lement)?|en cours|ce jour|current|now|today)`, 'i')
const CITIES = /\b(Douala|Yaound[eé]|Bafoussam|Garoua|Bamenda|Buea|Limb[eé]|Kribi|Maroua|Ngaound[eé]r[eé]|Bertoua|Ebolowa|Edea|Nkongsamba|Abidjan|Dakar|Lom[eé]|Cotonou|Libreville|Kinshasa|Brazzaville|Bangui|N'Djamena|Lagos|Accra|Paris|Lyon|Marseille|Lille|Toulouse|Bordeaux|Montr[eé]al|Qu[eé]bec|Bruxelles|Gen[eè]ve|Cameroun|Cameroon)\b/i

function sectionOf(rawLine) {
  const line = rawLine.replace(/[:：]\s*$/, '').trim()
  const words = line.split(/\s+/).length
  // Un titre de section est court : 3 mots, ou 5 s'il est écrit en majuscules.
  const shaped = words <= 3 || (words <= 5 && line === line.toUpperCase())
  if (!shaped || line.length > 45 || /\d/.test(line)) return null
  return Object.entries(SECTION_LABELS).find(([, pattern]) => pattern.test(line))?.[0] || null
}

// Lignes coupées par l'extraction : « 2014 - » suivi de « 2019 ».
function joinBrokenLines(lines) {
  const result = []
  for (const line of lines) {
    const previous = result[result.length - 1]
    if (previous !== undefined && /(?:\s[-–—]|\sà|\sau)\s*$/.test(previous) && /^\s*((19|20)\d{2}|pr[eé]sent|aujourd|actuel|en cours|[a-zéû]{3,9}\.?\s+(19|20)\d{2})/i.test(line)) {
      result[result.length - 1] = `${previous.trimEnd()} ${line.trim()}`
      continue
    }
    result.push(line)
  }
  return result
}

const KNOWN_LANGUAGES = /\b(fran[cç]ais|anglais|espagnol|allemand|italien|portugais|arabe|chinois|mandarin|russe|japonais|n[ée]erlandais|swahili|lingala|wolof|haoussa|peul|fulfulde|ewondo|duala|douala|bassa|bamil[eé]k[eé]|ghomala|medumba|pidgin|camfranglais|english|french|spanish|german|italian|portuguese|arabic|chinese)\b/i
const LEVEL_WORDS = /matern|natif|native|biling|courant|fluent|avanc|interm|notion|d[eé]butant|beginner|scolaire|\b[abc][12]\b/i

function splitSections(lines) {
  const sections = { head: [], loose: [] }
  let current = 'head'
  for (const line of lines) {
    const section = sectionOf(line.replace(BULLET, '').trim())
    if (section) { current = section; sections[current] = sections[current] || []; continue }
    // Barre latérale lue avant le corps du CV : le nom et le titre peuvent suivre la liste des langues.
    if (current === 'languages' && !KNOWN_LANGUAGES.test(line) && !LEVEL_WORDS.test(line)) { sections.loose.push(line); continue }
    sections[current] = sections[current] || []
    sections[current].push(line)
  }
  return sections
}

// Paragraphe : les lignes coupées en cours de phrase sont recollées.
function joinParagraph(lines = []) {
  const parts = []
  for (const raw of lines) {
    const line = strip(raw.replace(BULLET, ''))
    if (!line) continue
    if (parts.length && !/[.!?:;]$/.test(parts[parts.length - 1]) && !BULLET.test(raw)) parts[parts.length - 1] += ` ${line}`
    else parts.push(line)
  }
  return parts.join('\n')
}

function splitTitleCompany(text) {
  const parts = text.split(/\s+(?:[—–|@•·]|-|chez|at)\s+/i).map(strip).filter(Boolean)
  if (parts.length >= 2) return { first: parts[0], second: parts.slice(1).join(' — ') }
  const comma = text.split(/,\s+/)
  return comma.length === 2 ? { first: comma[0], second: comma[1] } : { first: strip(text), second: '' }
}

// « Poste — Entreprise (2019 – 2021) », « Mars 2020 – Présent · Douala »…
function takeRange(text) {
  const match = text.match(RANGE)
  if (!match) return { rest: text, start: '', end: '' }
  const rest = strip(text.replace(match[0], '').replace(/[()[\]]/g, ' ').replace(/\s*[|·•,—–-]\s*$/, '').replace(/^\s*[|·•,—–-]\s*/, ''))
  return { rest, start: normalizeDate(match[1]), end: normalizeDate(match[2]) }
}

const HEADING_SEPARATOR = /\s(?:[—–|@]|-|chez|at)\s/i

function parseExperiences(lines = []) {
  const items = []
  let current = null
  lines.forEach((raw, index) => {
    const isBullet = BULLET.test(raw)
    const line = strip(raw.replace(BULLET, ''))
    if (!line) return
    if (isBullet) {
      if (!current) { current = { title: '', company: '', start: '', end: '', bullets: [] }; items.push(current) }
      current.bullets.push(line)
      return
    }
    const { rest, start, end } = takeRange(line)
    // Ligne de dates seule (avec éventuellement le lieu) : elle complète le poste en cours.
    if (start && current && !current.start && rest.split(/\s+/).length <= 4) { current.start = start; current.end = end; return }
    const next = lines[index + 1] || ''
    const nextHasDates = RANGE.test(next) && takeRange(strip(next)).rest.split(/\s+/).length <= 4
    const looksLikeHeading = !current || start || nextHasDates || (HEADING_SEPARATOR.test(line) && line.length <= 90)
    if (!looksLikeHeading) {
      // Mission du poste en cours ; une ligne qui continue la précédente (coupure en cours de phrase,
      // donc commençant par une minuscule) y est recollée. Une majuscule ouvre une nouvelle mission.
      const last = current.bullets[current.bullets.length - 1]
      const continues = last && !/[.!?;:]$/.test(last)
        && (/^[a-zà-ÿ()]/.test(line) || /[,(/&+-]$/.test(last) || /\s(?:de|du|des|et|en|à|au|aux|la|le|les|pour|avec|par|sur|dans|d'|l')$/i.test(last))
      if (continues) current.bullets[current.bullets.length - 1] = `${last} ${line}`
      else current.bullets.push(line)
      return
    }
    const { first, second } = splitTitleCompany(rest)
    current = { title: first, company: second, start, end, bullets: [] }
    items.push(current)
  })
  return items.filter((item) => item.title || item.bullets.length).map((item) => ({
    id: newId(),
    title: item.title,
    company: item.company,
    startDate: item.start,
    endDate: item.end,
    description: bulletsToHtml(item.bullets)
  }))
}

function parseEducation(lines = []) {
  const items = []
  for (const raw of lines) {
    const line = strip(raw.replace(BULLET, ''))
    if (!line) continue
    let { rest, start, end } = takeRange(line)
    if (!start) {
      const single = rest.match(/\(?\b((?:19|20)\d{2})\b\)?\s*$/)
      if (single) { end = single[1]; rest = strip(rest.replace(single[0], '')) }
    }
    // Ligne d'établissement ou de dates seule juste après un diplôme.
    const previous = items[items.length - 1]
    if (previous && !previous.school && !BULLET.test(raw) && (/universit|[eé]cole|institut|lyc[eé]e|coll[eè]ge|facult|school|academy|iut|bts/i.test(rest) || (!rest && (start || end)))) {
      if (rest) previous.school = rest
      if (start || end) { previous.startDate = previous.startDate || start; previous.endDate = previous.endDate || end }
      continue
    }
    const { first, second } = splitTitleCompany(rest)
    items.push({ id: newId(), degree: first, school: second, startDate: start, endDate: end, description: '' })
  }
  return items.filter((item) => item.degree || item.school)
}

/** Lecture par règles : moins fiable que l'IA, mais toujours disponible. */
export function parseResumeText(text) {
  const lines = joinBrokenLines(String(text || '').split(/\r?\n/).map((line) => line.replace(/\s+$/, '')).filter((line) => line.trim()))
  const all = lines.map((line) => strip(line))
  const joined = all.join('\n')
  const email = joined.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] || ''
  const phone = joined.match(/(?:\+|00)?\d[\d\s().-]{7,}\d/)?.[0]?.trim() || ''
  const sections = splitSections(lines)
  const head = [...(sections.head || []), ...(sections.loose || [])].map(strip)
  const isContact = (line) => /@|https?:|www\.|linkedin|github|\.com|\d{3,}/i.test(line)
  const isNameLike = (line) => !isContact(line) && !CITIES.test(line) && /^[\p{Lu}][\p{L}'’.-]*(?:\s+[\p{Lu}][\p{L}'’.-]*){1,4}$/u.test(line)

  const nameLine = head.find(isNameLike)
    || head.find((line) => !isContact(line) && !CITIES.test(line) && line.split(/\s+/).length >= 2 && line.split(/\s+/).length <= 5 && !/[.:,]$/.test(line))
    || all.find((line, index) => index < 6 && isNameLike(line))
  // Nom écrit en majuscules (« JEAN-PAUL ESSOMBA ») : remis en casse normale.
  const displayName = nameLine && nameLine === nameLine.toUpperCase()
    ? nameLine.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (match, before, letter) => before + letter.toUpperCase())
    : nameLine
  const nameParts = displayName ? displayName.split(/\s+/) : []
  const firstName = nameParts.shift() || ''
  const lastName = nameParts.join(' ')
  const afterName = nameLine ? head.slice(head.indexOf(nameLine) + 1) : head
  const title = afterName.find((line) => !isContact(line) && !CITIES.test(line) && line.split(/\s+/).length <= 8) || ''

  // Ville : partie d'une ligne de contact (« e-mail | téléphone | Douala, Cameroun ») ou ligne seule.
  const contactParts = all.flatMap((line) => line.split(/\s*[|•·]\s*/)).map(strip)
  const location = contactParts.find((part) => CITIES.test(part) && !/@/.test(part) && part.split(/\s+/).length <= 5) || ''

  const summary = textToHtml(joinParagraph(sections.summary))
  const skills = [...new Set((sections.skills || [])
    .flatMap((line) => line.replace(BULLET, '').split(/[,;|•]/))
    .map(strip)
    .filter((skill) => skill && skill.length <= 60))]
  const languages = (sections.languages || []).map((line) => {
    const [name, ...level] = strip(line.replace(BULLET, '')).split(/\s*[:—–|(-]\s*/)
    return { id: newId(), name: strip(name), level: normalizeLanguageLevel(level.join(' ').replace(/\)$/, '')) }
  }).filter((item) => item.name && item.name.length <= 40)

  const result = {
    personalInfo: { firstName, lastName, title, email, phone, location, summary },
    experiences: parseExperiences(sections.experience),
    education: parseEducation(sections.education),
    skills,
    languages
  }
  if (!hasContent(result)) throw new Error('Aucune information de CV lisible n’a été trouvée dans ce fichier.')
  return result
}
