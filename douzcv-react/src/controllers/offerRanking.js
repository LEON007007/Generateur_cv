/**
 * Classement des offres selon le CV, partagé par la page Offres (navigateur) et le rapport du matin (serveur).
 * `generate` appelle l'IA : /api/gemini dans le navigateur, directement le modèle sur le serveur.
 * Extensions « .js » obligatoires : ce fichier est aussi lu par Node.
 */

import { buildMatchProfile, scoreOffer } from './jobMatchController.js'
import { isInternship } from './jobDetailsController.js'
import { buildCandidateProfile, parseJsonObject } from './applicationController.js'

const MAX_RANKED_OFFERS = 90
const MAX_MORE_INTERNSHIPS = 20 // stages du métier du CV restés sous les 90 premières : ils sont notés aussi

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
export async function rankOffers({ cv, offers, generate }) {
  const profile = buildMatchProfile(cv)
  const sorted = offers
    .map((offer) => ({ offer, score: scoreOffer(offer, profile).score }))
    .sort((a, b) => b.score - a.score || (b.offer.publishedAt || '').localeCompare(a.offer.publishedAt || ''))
  const internships = sorted.slice(MAX_RANKED_OFFERS).filter(({ offer, score }) => score > 0 && isInternship(offer)).slice(0, MAX_MORE_INTERNSHIPS)
  const candidates = [...sorted.slice(0, MAX_RANKED_OFFERS), ...internships].map(({ offer }) => offer)
  if (!candidates.length) return new Map()

  const list = candidates.map((offer, index) => ({
    n: index,
    poste: offer.title,
    entreprise: offer.company || '',
    lieu: [offer.city, offer.country].filter(Boolean).join(', '),
    ...(isInternship(offer) && { stage: true }),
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

  const response = await generate({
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
  return ranking
}
