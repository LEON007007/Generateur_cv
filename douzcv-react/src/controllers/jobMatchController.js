/**
 * Compatibilité CV ↔ offre d'emploi (sans IA, instantané).
 * Compare le titre, les compétences, les expériences et les formations du CV
 * au titre et à la description de l'offre. Score de 0 à 100.
 */

const STOP_WORDS = new Set([
  'les', 'des', 'une', 'pour', 'avec', 'dans', 'sur', 'par', 'aux', 'est', 'son', 'ses', 'leur', 'nous', 'vous',
  'qui', 'que', 'quoi', 'mon', 'mes', 'notre', 'votre', 'plus', 'tout', 'tous', 'toute', 'toutes', 'entre', 'chez',
  'and', 'the', 'for', 'with', 'from', 'senior', 'junior', 'confirme', 'debutant', 'stagiaire', 'stage',
  'poste', 'offre', 'emploi', 'recrutement', 'recrute', 'h/f', 'f/h', 'cdi', 'cdd', 'temps', 'plein', 'partiel',
  'niveau', 'ans', 'annee', 'annees', 'experience', 'experiences', 'entreprise', 'societe', 'cameroun', 'douala', 'yaounde'
])

export const normalizeText = (value = '') => String(value)
  .replace(/<[^>]*>/g, ' ')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9+#.\s/-]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

// Mots significatifs, au singulier approximatif ("comptables" → "comptable").
export function keywords(value = '') {
  return [...new Set(
    normalizeText(value)
      .split(/[\s/-]+/)
      .map((word) => word.replace(/[.]+$/, ''))
      .filter((word) => word.length >= 3 && !STOP_WORDS.has(word) && !/^\d+$/.test(word))
      .map((word) => (word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word))
  )]
}

const containsWord = (text, word) => new RegExp(`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?([^a-z0-9]|$)`).test(text)

/** Profil de recherche extrait du CV. */
export function buildMatchProfile({ personalInfo = {}, skills = [], experiences = [], education = [] }) {
  return {
    titleTerms: keywords(personalInfo.title),
    skills: skills.map((skill) => ({ label: skill, normalized: normalizeText(skill) })).filter((skill) => skill.normalized.length >= 2),
    experienceTerms: keywords(experiences.map((item) => item.title).join(' ')),
    educationTerms: keywords(education.map((item) => item.degree).join(' '))
  }
}

/** Mot-clé proposé pour la recherche : le terme principal du titre du CV. */
export function suggestedSearchQuery(personalInfo = {}) {
  return keywords(personalInfo.title)[0] || ''
}

/**
 * @returns {{ score: number, matched: string[] }} score 0-100 et éléments du CV retrouvés dans l'offre
 */
export function scoreOffer(offer, profile) {
  const title = normalizeText(offer.title)
  const text = normalizeText(`${offer.title} ${offer.description || ''}`)
  const matched = []
  let score = 0

  // Titre du CV retrouvé dans le titre de l'offre : critère le plus fort (40).
  if (profile.titleTerms.length) {
    const hits = profile.titleTerms.filter((term) => containsWord(title, term))
    score += 40 * (hits.length / profile.titleTerms.length)
    matched.push(...hits)
    // Sinon, présent dans la description (10).
    const textHits = profile.titleTerms.filter((term) => !hits.includes(term) && containsWord(text, term))
    score += 10 * (textHits.length / profile.titleTerms.length)
  }

  // Compétences citées dans l'offre (35, saturé à 5 compétences).
  const skillHits = profile.skills.filter((skill) => containsWord(text, skill.normalized))
  score += 35 * Math.min(1, skillHits.length / Math.min(5, Math.max(1, profile.skills.length)))
  matched.push(...skillHits.map((skill) => skill.label))

  // Anciens postes proches du titre de l'offre (10).
  const experienceHits = profile.experienceTerms.filter((term) => containsWord(title, term) && !matched.includes(term))
  score += Math.min(10, experienceHits.length * 5)
  matched.push(...experienceHits)

  // Formation mentionnée (5).
  if (profile.educationTerms.some((term) => containsWord(text, term))) score += 5

  return { score: Math.min(100, Math.round(score)), matched: [...new Set(matched)].slice(0, 5) }
}

export function matchLevel(score) {
  if (score >= 60) return 'high'
  if (score >= 30) return 'medium'
  return 'low'
}
