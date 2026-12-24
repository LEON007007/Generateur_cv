/**
 * IA (Gemini) au service des candidatures :
 *  1. rankOffersWithAi  : classe les offres selon le CV des candidatures (un seul appel par recherche).
 *  2. testCompatibility : score de compatibilité détaillé entre le CV et UNE offre.
 *  3. adaptCvToOffer + buildAdaptedCv : CV réécrit pour l'offre (titre, résumé, ordre des compétences, expériences
 *                         reformulées) SANS aucun fait nouveau — il devient une copie dans Mes CV.
 */

import { generateWithGemini } from './geminiController'
import { buildMatchProfile, scoreOffer } from './jobMatchController'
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
 * Limite de taille de la requête : les offres les plus proches du CV (mots-clés), puis les plus récentes, passent d'abord.
 */
export async function rankOffersWithAi({ cv, cvKey, offers }) {
  const profile = buildMatchProfile(cv)
  const candidates = offers
    .map((offer) => ({ offer, score: scoreOffer(offer, profile).score }))
    .sort((a, b) => b.score - a.score || (b.offer.publishedAt || '').localeCompare(a.offer.publishedAt || ''))
    .slice(0, MAX_RANKED_OFFERS)
    .map(({ offer }) => offer)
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

// Texte comparable : sans balises, accents, ponctuation ni majuscules.
const plain = (value = '') => String(value).replace(/<[^>]*>/g, ' ').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').replace(/\s+/g, ' ').trim()

// La compétence est-elle décrite par la preuve ? (au moins un mot significatif en commun, à la racine près)
function sharesStem(skill, proof) {
  const stems = new Set(plain(proof).split(' ').filter((word) => word.length >= 3).map((word) => word.slice(0, 6)))
  return plain(skill).split(' ').filter((word) => word.length >= 3).some((word) => stems.has(word.slice(0, 6)))
}

// Texte échappé, avec les mots-clés **en gras** de l'IA rendus en <strong>.
const richText = (text = '') => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/\*\*([^*\n]{1,80})\*\*/g, '<strong>$1</strong>')
  .replace(/\*\*/g, '')

const toParagraphHtml = (text = '') => String(text)
  .split(/\n{2,}/).map((part) => part.trim()).filter(Boolean)
  .map((part) => `<p>${richText(part).replace(/\n/g, '<br>')}</p>`).join('')

const toBulletsHtml = (text = '') => {
  const lines = String(text).split(/\n|•/).map((line) => line.replace(/^[-–]\s*|^\*\s+/, '').trim()).filter(Boolean)
  if (lines.length < 2) return toParagraphHtml(text)
  return `<ul>${lines.map((line) => `<li>${richText(line)}</li>`).join('')}</ul>`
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

  const prompt = `Réécris ce CV pour l'offre ci-dessous : il doit SÉDUIRE le recruteur dès la première lecture, avec une
plume élégante, précise et percutante, tout en restant STRICTEMENT honnête.

HONNÊTETÉ (non négociable) :
- N'invente AUCUN fait : pas de nouvel employeur, diplôme, chiffre, durée, outil, compétence ni responsabilité absente du CV.
- Tu peux : reformuler avec le vocabulaire de l'offre, mettre en valeur ce qui est pertinent, montrer à quoi servait chaque tâche.

STYLE ATTENDU :
- "titre" : reprends l'intitulé exact du poste de l'offre s'il reste vrai au vu du CV (même métier) ; sinon garde le titre actuel.
- "resume" : un paragraphe de 3 phrases (45 à 75 mots), style CV sans pronom (ni « je », ni « il/elle ») :
  1) accroche : le métier visé et le domaine d'expertise ;
  2) les 2 ou 3 savoir-faire du CV qui répondent le mieux aux missions de l'offre ;
  3) la valeur apportée au poste (outils maîtrisés, qualités prouvées par le parcours), tournée vers le recruteur.
  Chaque affirmation du résumé doit être justifiée par une ligne du CV : n'écris pas « code maintenable »,
  « interfaces performantes » ou « gestion administrative » si le CV ne le dit pas.
  Mets en **gras** 2 à 3 mots-clés de l'offre. Vocabulaire riche et professionnel ; interdits : clichés creux
  (« passionné », « dynamique et motivé », « force de proposition »), superlatifs non prouvés (« expert », « exceptionnel »),
  nom de l'entreprise qui recrute.
- "experiences" : pour chaque expérience, 2 à 6 puces, les plus utiles pour ce poste en premier. Chaque puce :
  • commence par un verbe d'action précis et FIDÈLE au rôle, au participe passé (Assuré, Réalisé, Préparé, Géré, Intégré,
    Développé, Suivi, Accueilli…) — jamais un verbe qui grossit le rôle (Piloté, Dirigé) si le CV ne le dit pas ;
  • suit le schéma action + objet + finalité (« … afin de garantir / pour fiabiliser / permettant de… ») ; la finalité
    doit découler logiquement de la tâche, sans chiffre ni résultat inventé ;
  • fait 10 à 20 mots, et met en **gras** 1 à 2 mots-clés de l'offre qu'elle couvre réellement.
  CONSERVE TOUTES les tâches de la description (tu peux en regrouper deux proches). N'ajoute aucune tâche ni aucun outil,
  technologie ou qualité technique absent de CETTE expérience (n'écris pas « responsive » ou « Git » si la description ne
  les mentionne pas). Si la description est vide ou vague, reformule seulement l'intitulé du poste en une puce.
- "competences" : les compétences du CV, copiées à l'identique, triées de la plus utile à la moins utile pour ce poste.
- "libelles" : pour les compétences dont le nom peut être plus professionnel SANS changer de sens, le nouveau libellé
  (2 à 5 mots), ex. « Excel » → « Microsoft Excel », « Accueil client » → « Accueil et relation client ».
  Ne renomme pas un nom d'outil ou de technologie déjà standard (React, Git, Figma, Node.js, Sage 100).
- "competences_prouvees" : 0 à 5 compétences DEMANDÉES par l'offre, absentes de la liste "competences", mais clairement
  prouvées par une expérience ou une formation du CV ; libellé soigné. "preuve" = extrait COPIÉ MOT POUR MOT du CV.
${analysis?.gaps?.length ? `- Points faibles déjà identifiés (ne les comble PAS en inventant) : ${analysis.gaps.join(' ; ')}\n` : ''}
Réponds UNIQUEMENT en JSON : {"titre": "...", "resume": "...", "competences": ["..."], "libelles": [{"original": "...", "libelle": "..."}], "competences_prouvees": [{"competence": "...", "preuve": "..."}], "experiences": [{"index": 0, "puces": ["...", "..."]}]}

CV ACTUEL :
${JSON.stringify(candidate)}

OFFRE :
Poste : ${target.title}
Entreprise : ${target.company || ''}
Lieu : ${target.city || ''}
Description : ${short(target.description, 3000)}`

  const response = await generateWithGemini({
    prompt,
    systemInstruction: 'Tu es un rédacteur de CV haut de gamme, reconnu par les recruteurs d’Afrique francophone pour des CV élégants, clairs et convaincants. Tu adaptes un CV à une offre sans jamais inventer de fait. Réponds seulement avec un objet JSON valide en français.',
    maxOutputTokens: 4096,
    json: true
  })
  const result = parseJsonObject(response)
  const lower = (value) => String(value).toLocaleLowerCase('fr').trim()

  // Compétences ajoutées : gardées seulement si leur preuve figure vraiment dans le CV
  // et si la compétence est bien décrite par cette preuve (contrôle dans le code, pas par l'IA).
  const cvText = plain([
    candidate.titre, candidate.resume, ...experiences.map((item) => `${item.poste} ${item.description}`),
    ...candidate.formations, ...skills
  ].join(' '))
  const addedSkills = (Array.isArray(result.competences_prouvees) ? result.competences_prouvees : [])
    .map((item) => ({ skill: String(item?.competence || '').trim().slice(0, 60), proof: plain(item?.preuve) }))
    .filter(({ skill, proof }) => skill && proof.length >= 6 && cvText.includes(proof) && sharesStem(skill, proof))
    .filter(({ skill }) => !skills.some((existing) => lower(existing) === lower(skill)))
    .map(({ skill }) => skill.charAt(0).toLocaleUpperCase('fr') + skill.slice(1))
    .slice(0, 5)

  // Libellés plus professionnels : seulement pour une compétence du CV, et de même sens (racine commune).
  const skillLabels = {}
  for (const item of Array.isArray(result.libelles) ? result.libelles : []) {
    const original = skills.find((existing) => lower(existing) === lower(item?.original))
    const label = String(item?.libelle || '').trim().slice(0, 50)
    // Refusé : un mot générique plaqué devant un nom d'outil (« Environnement Node.js », « Bibliothèque React »).
    const padded = /^(environnement|biblioth[eè]que|framework|langage|outil|logiciel|d[ée]veloppement|plateforme|technologie)\b/i.test(label)
      && !/\s/.test(original.trim())
    if (original && label && !padded && lower(label) !== lower(original) && sharesStem(label, original)) skillLabels[original] = label
  }

  return {
    suggestedTitle: String(result.titre || ''),
    suggestedSummary: String(result.resume || ''),
    skillLabels,
    // Seules les compétences déjà présentes sont gardées (orthographe d'origine).
    suggestedSkills: (Array.isArray(result.competences) ? result.competences : [])
      .map((skill) => skills.find((existing) => lower(existing) === lower(skill)))
      .filter(Boolean),
    addedSkills: [...new Set(addedSkills)],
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
  // Compétences prouvées par le CV et demandées par l'offre : placées juste après les plus utiles.
  const added = (analysis.addedSkills || []).filter((skill) => !skills.includes(skill))
  const labels = analysis.skillLabels || {}
  const reordered = [...new Set([...highlighted, ...added, ...skills.filter((skill) => !highlighted.includes(skill))]
    .map((skill) => labels[skill] || skill))]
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
