/**
 * IA (Gemini) au service des candidatures :
 *  1. rankOffersWithAi  : classe les offres selon le CV des candidatures (un seul appel par recherche).
 *  2. testCompatibility : score de compatibilité détaillé entre le CV et UNE offre.
 *  3. adaptCvToOffer + buildAdaptedCv : CV réécrit pour l'offre (titre, résumé, ordre des compétences, expériences
 *                         reformulées) SANS aucun fait nouveau — il devient une copie dans Mes CV.
 */

import { generateWithGemini } from './geminiController'
import { analyzeJobMatch, buildCandidateProfile, parseJsonObject } from './applicationController'

const MAX_RANKED_OFFERS = 90
const rankingCache = new Map()

const short = (value = '', length = 160) => {
  const text = String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length > length ? `${text.slice(0, length)}…` : text
}

// Profil compact du candidat pour le classement (peu de jetons).
function compactProfile(cv) {
  const profile = buildCandidateProfile(cv)
  return {
    titre: profile.title,
    resume: short(profile.summary, 300),
    competences: profile.skills.slice(0, 15),
    experiences: profile.experiences.slice(0, 6).map((item) => `${item.title}${item.company ? ` (${item.company})` : ''}`),
    formations: profile.education.slice(0, 4).map((item) => item.degree),
    langues: profile.languages.map((item) => item.name).filter(Boolean)
  }
}

/**
 * Entrées [n, score, raison] de la réponse. Si le JSON est mal fermé ou tronqué (cela arrive),
 * les entrées complètes sont relues une à une.
 */
function readRankingEntries(response) {
  try {
    const result = parseJsonObject(response)
    if (Array.isArray(result.r) && result.r.length) return result.r
  } catch { /* lecture tolérante ci-dessous */ }
  const entries = []
  const pattern = /\[\s*(\d+)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*"((?:[^"\\]|\\.)*)"\s*\]/g
  for (const match of String(response).matchAll(pattern)) {
    entries.push([Number(match[1]), Number(match[2]), match[3].replace(/\\"/g, '"')])
  }
  return entries
}

/**
 * Classe les offres selon le CV. Renvoie une Map id → { score, reason }.
 * Les offres les plus récentes sont envoyées en priorité (limite de taille de la requête).
 */
export async function rankOffersWithAi({ cv, cvKey, offers }) {
  const candidates = [...offers]
    .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))
    .slice(0, MAX_RANKED_OFFERS)
  if (!candidates.length) return new Map()

  const cacheKey = `${cvKey}:${candidates.map((offer) => offer.id).join(',')}`
  if (rankingCache.has(cacheKey)) return rankingCache.get(cacheKey)

  const list = candidates.map((offer, index) => ({
    n: index,
    poste: offer.title,
    entreprise: offer.company || '',
    lieu: [offer.city, offer.country].filter(Boolean).join(', '),
    extrait: short(offer.description, 180)
  }))

  const prompt = `Note la pertinence de chaque offre d'emploi pour ce candidat, de 0 à 100.
Raisonne sur le SENS (métier, secteur, compétences, niveau), pas seulement sur les mots exacts :
« comptabilité » correspond à « comptable », « accountant », « gestionnaire financier ».
Barème : 80-100 = métier et compétences très proches ; 50-79 = métier proche ou compétences transférables ;
20-49 = lien faible ; 0-19 = sans rapport. Les offres en anglais comptent autant que celles en français.
Le candidat peut viser PLUSIEURS métiers : son titre, mais aussi chacune de ses expériences et formations.
Une offre proche de l'une de ses expériences passées est pertinente, même si elle diffère de son titre.
Réponds UNIQUEMENT en JSON : {"r": [[n, score, "raison très courte en français (8 mots max)"], ...]}
avec une entrée pour CHAQUE offre (n = numéro de l'offre).

CANDIDAT:
${JSON.stringify(compactProfile(cv))}

OFFRES:
${JSON.stringify(list)}`

  const response = await generateWithGemini({
    prompt,
    systemInstruction: 'Tu es un recruteur expérimenté en Afrique francophone et anglophone. Tu évalues objectivement la pertinence d’offres d’emploi pour un candidat. Réponds seulement avec un objet JSON valide.',
    maxOutputTokens: 8000,
    json: true
  })

  const ranking = new Map()
  for (const entry of readRankingEntries(response)) {
    const [index, score, reason] = Array.isArray(entry) ? entry : [entry?.n, entry?.score, entry?.reason]
    const offer = candidates[Number(index)]
    const value = Number(score)
    if (offer && Number.isFinite(value)) {
      ranking.set(offer.id, { score: Math.max(0, Math.min(100, Math.round(value))), reason: String(reason || '').slice(0, 120) })
    }
  }
  if (!ranking.size) throw new Error('Le classement IA n’a renvoyé aucun résultat.')
  rankingCache.set(cacheKey, ranking)
  return ranking
}

/** Texte de l'offre pour l'analyse (titre seul si le site n'a pas fourni de description). */
const offerForAnalysis = (offer) => ({
  title: offer.title,
  company: offer.company,
  city: [offer.city, offer.country].filter(Boolean).join(', '),
  description: offer.description?.trim()
    || `Poste : ${offer.title}${offer.company ? ` chez ${offer.company}` : ''}${offer.contractType ? ` (${offer.contractType})` : ''}. Description détaillée non disponible.`
})

/** Score de compatibilité détaillé (points forts, manques, suggestions) entre un CV et une offre. */
export async function testCompatibility({ cv, offer }) {
  return analyzeJobMatch({ application: offerForAnalysis(offer), profile: buildCandidateProfile(cv) })
}

const toParagraphHtml = (text = '') => String(text)
  .split(/\n{2,}/).map((part) => part.trim()).filter(Boolean)
  .map((part) => `<p>${part.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`).join('')

const toBulletsHtml = (text = '') => {
  const lines = String(text).split(/\n|•/).map((line) => line.replace(/^[-–*]\s*/, '').trim()).filter(Boolean)
  if (lines.length < 2) return toParagraphHtml(text)
  return `<ul>${lines.map((line) => `<li>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</li>`).join('')}</ul>`
}

/**
 * Réécriture du CV pour une offre précise (appel Gemini dédié) : titre, résumé, ordre des compétences
 * et descriptions d'expériences orientés vers l'offre, SANS fait nouveau.
 * Renvoie { suggestedTitle, suggestedSummary, suggestedSkills, experienceRewrites } pour buildAdaptedCv.
 */
export async function adaptCvToOffer({ cv, offer, analysis }) {
  const skills = cv.skills || []
  const experiences = (cv.experiences || []).map((item, index) => ({
    index,
    poste: item.title || '',
    entreprise: item.company || '',
    periode: [item.startDate, item.endDate].filter(Boolean).join(' – '),
    description: short(item.description, 900)
  }))
  const candidate = {
    titre: cv.personalInfo?.title || '',
    resume: short(cv.personalInfo?.summary, 1200),
    competences: skills,
    experiences,
    formations: (cv.education || []).map((item) => [item.degree, item.school].filter(Boolean).join(' — ')),
    langues: (cv.languages || []).map((item) => item.name).filter(Boolean)
  }
  const target = offerForAnalysis(offer)

  const prompt = `Adapte ce CV à l'offre ci-dessous pour maximiser ses chances, en restant STRICTEMENT honnête.
RÈGLES :
- N'invente AUCUN fait : pas de nouvel employeur, diplôme, chiffre, outil, compétence ni responsabilité absente du CV.
- Tu peux : reformuler avec le vocabulaire de l'offre, mettre en avant ce qui est pertinent, retirer l'accent sur ce qui ne l'est pas.
- "titre" : intitulé professionnel aligné sur le poste visé, seulement s'il reste vrai au vu du CV (sinon garde le titre actuel).
- "resume" : 3 à 4 phrases NOUVELLES orientées vers ce poste (n'écris pas le même texte que le résumé actuel).
- "competences" : les compétences du CV, copiées à l'identique, triées de la plus utile à la moins utile pour ce poste.
- "experiences" : pour chaque expérience, 2 à 4 puces qui reformulent sa description actuelle en valorisant ce qui sert ce poste ; si la description est vide ou vague, reformule seulement l'intitulé du poste sans ajouter de tâche.
${analysis?.gaps?.length ? `- Points faibles déjà identifiés (ne les comble PAS en inventant) : ${analysis.gaps.join(' ; ')}\n` : ''}
Réponds UNIQUEMENT en JSON : {"titre": "...", "resume": "...", "competences": ["..."], "experiences": [{"index": 0, "puces": ["...", "..."]}]}

CV ACTUEL :
${JSON.stringify(candidate)}

OFFRE :
Poste : ${target.title}
Entreprise : ${target.company || ''}
Lieu : ${target.city || ''}
Description : ${short(target.description, 3000)}`

  const response = await generateWithGemini({
    prompt,
    systemInstruction: 'Tu es un rédacteur de CV expert du marché africain. Tu adaptes un CV à une offre sans jamais inventer de fait. Réponds seulement avec un objet JSON valide en français.',
    maxOutputTokens: 4096,
    json: true
  })
  const result = parseJsonObject(response)
  const lower = (value) => String(value).toLocaleLowerCase('fr').trim()
  return {
    suggestedTitle: String(result.titre || ''),
    suggestedSummary: String(result.resume || ''),
    // Seules les compétences déjà présentes sont gardées (orthographe d'origine).
    suggestedSkills: (Array.isArray(result.competences) ? result.competences : [])
      .map((skill) => skills.find((existing) => lower(existing) === lower(skill)))
      .filter(Boolean),
    experienceRewrites: (Array.isArray(result.experiences) ? result.experiences : [])
      .filter((item) => Number.isInteger(item?.index) && item.index >= 0 && item.index < experiences.length && Array.isArray(item.puces))
      .map((item) => ({ index: item.index, text: item.puces.map(String).filter(Boolean).join('\n') }))
      .filter((item) => item.text)
  }
}

/**
 * CV adapté à l'offre : aucun fait n'est ajouté (seule la formulation change, et les compétences
 * proposées sont filtrées sur celles du CV).
 */
export function buildAdaptedCv(cv, analysis) {
  const skills = cv.skills || []
  const highlighted = [...new Set((analysis.suggestedSkills || []).filter((skill) => skills.includes(skill)))]
  const reordered = [...highlighted, ...skills.filter((skill) => !highlighted.includes(skill))]
  const rewrites = new Map((analysis.experienceRewrites || []).map((item) => [item.index, item.text]))

  return {
    ...cv,
    personalInfo: {
      ...cv.personalInfo,
      title: analysis.suggestedTitle?.trim() || cv.personalInfo?.title || '',
      summary: analysis.suggestedSummary?.trim() ? toParagraphHtml(analysis.suggestedSummary) : cv.personalInfo?.summary || ''
    },
    skills: reordered,
    experiences: (cv.experiences || []).map((item, index) => (
      rewrites.has(index) ? { ...item, description: toBulletsHtml(rewrites.get(index)) } : item
    ))
  }
}
