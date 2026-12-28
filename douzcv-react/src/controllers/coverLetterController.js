import { generateWithGemini } from './geminiController.js'
import { parseJsonObject } from './applicationController.js'
import { LETTER_STYLE } from '../models/redaction.js'

export const COVER_LETTER_SYSTEM_INSTRUCTION = `Tu rédiges le CORPS d'une lettre de motivation professionnelle en français pour douzCv.
Règles :
- Sortie = uniquement 3 à 4 paragraphes du corps (pas d'en-tête, pas de date, pas d'objet, pas de formule de politesse, pas de signature).
- Pas de markdown, pas de titres, pas de meta-commentaires.
- 130 à 220 mots. Chaque paragraphe porte une seule idée : le besoin du recruteur, un fait du parcours qui y répond, un second fait, l'envie de se rencontrer.
- N'indique ni si la personne est un homme ou une femme, sauf si le CV le dit.
- Suis la consigne de ton du modèle sans quitter ce style.

${LETTER_STYLE}`

const TONE_BY_TEMPLATE = {
  "L'Exécutif": 'Leadership, résultats chiffrés, vision stratégique, registre formel.',
  'Le Minimaliste (ATS)': 'Phrases courtes, mots-clés de l\'offre, ton direct.',
  "L'ATS Bleu": 'Sobre et structuré, mots-clés de l\'offre, résultats concrets.',
  "L'Européen": 'Clair et factuel, parcours chronologique, compétences et langues mises en avant.',
  "L'Académique & Recherche": 'Rigueur, méthode, projets et publications mentionnés dans le CV.',
  'Le Tech Lead': 'Impact technique, delivery, équipe, technologies citées dans le CV.',
  'Le Silicon Valley': 'Impact produit, growth mindset, concision.',
  "L'Ingénieur & Industriel": 'Sécurité, process, terrain, conformité.',
  'Le Créatif': 'Voix distinctive, accroche soignée, rester professionnel.',
  "L'Élégant Prestige": 'Élégance, discrétion, excellence de service.',
  'Le Portfolio Visuel': 'Réalisations concrètes, sens esthétique lié au métier.',
  'Le Condensé 1-Page': 'Ultra-synthétique, une idée forte par paragraphe.',
  "L'International / Expat": 'Mobilité, langues du CV, adaptabilité culturelle.',
  'Le Polyvalent Pro-Afrique': 'Impact local, polyvalence, contexte africain si pertinent.'
}

export function stripHtml(html) {
  if (!html) return ''
  return html.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim()
}

export function getToneGuidance(selectedTemplate) {
  return TONE_BY_TEMPLATE[selectedTemplate] || 'Professionnel, clair, orienté résultats, registre formel.'
}

export function formatLetterDateFr(date = new Date()) {
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatLetterDateDisplay(value) {
  if (!value) return ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value

  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
}

export function ensureLetterStructure(meta, personalInfo) {
  const first = personalInfo?.firstName || ''
  const last = personalInfo?.lastName || ''
  const fullName = [first, last].filter(Boolean).join(' ')
  const city = personalInfo?.location?.split(',')[0]?.trim() || personalInfo?.location?.trim() || ''

  return {
    ...meta,
    jobTitle: meta.jobTitle?.trim() ? meta.jobTitle : '',
    companyName: meta.companyName?.trim() ? meta.companyName : '',
    place: meta.place?.trim() ? meta.place : city,
    letterDate: meta.letterDate?.trim() ? meta.letterDate : formatLetterDateFr(),
    // Destinataire inconnu : rien dans le bloc adresse (« Madame, Monsieur, » est la formule d'appel).
    recipientName: meta.recipientName?.trim() ? meta.recipientName : '',
    subject: meta.subject?.trim()
      ? meta.subject
      : meta.jobTitle?.trim()
        ? `Candidature au poste de ${meta.jobTitle.trim()}`
        : '',
    salutation: meta.salutation?.trim() ? meta.salutation : 'Madame, Monsieur,',
    closing: meta.closing?.trim()
      ? meta.closing
      : "Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.",
    signatureName: meta.signatureName?.trim() ? meta.signatureName : fullName
  }
}

/** Si l'IA renvoie une lettre complète, tente d'en extraire le corps */
export function extractBodyFromAiResponse(text) {
  if (!text?.trim()) return ''
  const raw = text.trim()
  const salutationMatch = raw.match(/Madame, Monsieur[,]?/i)
  const closingMatch = raw.match(
    /(Je vous prie d[\u2019']agréer|Veuillez agréer|Cordialement|Salutations distinguées)/i
  )

  if (salutationMatch && closingMatch) {
    const start = salutationMatch.index + salutationMatch[0].length
    const end = closingMatch.index
    if (end > start) {
      return raw.slice(start, end).trim()
    }
  }

  if (raw.includes('Objet :')) {
    const afterObjet = raw.split(/Objet\s*:/i)[1]
    if (afterObjet) {
      const bodyPart = afterObjet.replace(/^[^\n]*\n/, '').trim()
      if (bodyPart.length > 80) return bodyPart
    }
  }

  return raw
}

export function buildCvContextSnapshot(state) {
  const { personalInfo, experiences, education, skills, languages, selectedTemplate } = state
  const summaryPlain = stripHtml(personalInfo?.summary || '')

  const expLines = (experiences || []).map((exp) => {
    const desc = stripHtml(exp.description || '')
    return `- ${exp.title || 'Poste'} @ ${exp.company || 'Entreprise'} (${exp.startDate || '?'}–${exp.endDate || '?'})${desc ? ` : ${desc}` : ''}`
  })

  const eduLines = (education || []).map((edu) =>
    `- ${edu.degree || 'Diplôme'} — ${edu.school || 'Établissement'}`
  )

  const skillsJoined = (skills || []).join(', ') || 'Non renseigné'
  const languagesJoined = (languages || [])
    .map((l) => `${l.name || 'Langue'} (${l.level || ''})`)
    .join(', ') || 'Non renseigné'

  return [
    `Modèle CV douzCv : ${selectedTemplate || "L'Exécutif"}`,
    `Nom : ${[personalInfo?.firstName, personalInfo?.lastName].filter(Boolean).join(' ') || 'Non renseigné'}`,
    `Titre : ${personalInfo?.title || 'Non renseigné'}`,
    `Contact : ${[personalInfo?.email, personalInfo?.phone, personalInfo?.location].filter(Boolean).join(' · ') || 'Non renseigné'}`,
    `Résumé : ${summaryPlain || 'Non renseigné'}`,
    'Expériences :',
    expLines.length ? expLines.join('\n') : '- Aucune expérience renseignée',
    'Formation :',
    eduLines.length ? eduLines.join('\n') : '- Aucune formation renseignée',
    `Compétences : ${skillsJoined}`,
    `Langues : ${languagesJoined}`
  ].join('\n')
}

export function buildCoverLetterUserPrompt(state, coverLetterMeta) {
  const {
    jobTitle = '',
    companyName = '',
    jobReference = '',
    jobDescription = ''
  } = coverLetterMeta || {}

  const cvSnapshot = buildCvContextSnapshot(state)
  const templateId = coverLetterMeta?.letterTemplateId || state.selectedTemplate
  const toneGuidance = getToneGuidance(templateId)

  const parts = [
    'Rédige une lettre de motivation en français pour le poste suivant.',
    '',
    `POSTE : ${jobTitle || 'Poste à pourvoir'}`,
    `ENTREPRISE : ${companyName || 'Entreprise cible'}`,
  ]

  if (jobReference?.trim()) {
    parts.push(`RÉFÉRENCE OFFRE : ${jobReference.trim()}`)
  }

  if (jobDescription?.trim()) {
    parts.push('', 'DESCRIPTION DE L\'OFFRE (extraits) :', jobDescription.trim())
  }

  parts.push(
    '',
    `PROFIL DU CANDIDAT (extrait du CV douzCv, modèle lettre « ${templateId || "L'Exécutif"} ») :`,
    cvSnapshot,
    '',
    `CONSIGNES DE TON : ${toneGuidance}`,
    '',
    'Produis uniquement les paragraphes du corps de la lettre (sans en-tête ni formule de politesse).'
  )

  return parts.join('\n')
}

export async function generateCoverLetterFromCv(state, coverLetterMeta) {
  const prompt = buildCoverLetterUserPrompt(state, coverLetterMeta)
  return generateWithGemini({
    prompt,
    systemInstruction: COVER_LETTER_SYSTEM_INSTRUCTION
  })
}

// --- Formule de politesse proposée par l'IA ---

export const CLOSING_SYSTEM_INSTRUCTION = `Tu rédiges UNIQUEMENT la formule de politesse finale d'une lettre de motivation en français.
Règles :
- Une seule phrase complète, de 15 à 40 mots, registre soutenu et chaleureux, vouvoiement.
- Reprends la formule d'appel fournie à l'identique, encadrée de virgules (ex. « Je vous prie d'agréer, Madame, Monsieur, l'expression… »).
- Pas de guillemets, pas de signature, pas de « Cordialement » seul, pas de commentaire.`

/** Consigne : ton du modèle, destinataire, poste ; demande une variante si une formule existe déjà. */
export function buildClosingPrompt(letter = {}, previous = '') {
  return [
    `Formule d'appel : ${letter.salutation?.trim() || 'Madame, Monsieur,'}`,
    letter.recipientName?.trim() ? `Destinataire : ${letter.recipientName.trim()}` : '',
    letter.companyName?.trim() ? `Entreprise : ${letter.companyName.trim()}` : '',
    letter.jobTitle?.trim() ? `Poste : ${letter.jobTitle.trim()}` : '',
    `Ton : ${getToneGuidance(letter.letterTemplateId)}`,
    previous?.trim() ? `Formule actuelle, à ne pas répéter : ${previous.trim()}` : '',
    'Écris la formule de politesse.'
  ].filter(Boolean).join('\n')
}

/** Garde la première ligne utile de la réponse, sans guillemets ni puce autour. */
export function cleanClosing(text) {
  const line = String(text || '').split('\n').map((item) => item.trim()).find(Boolean) || ''
  return line.replace(/^[-•*\s"«“]+|[\s"»”]+$/g, '')
}

export async function generateClosingFormula(letter, previous = '') {
  const closing = cleanClosing(await generateWithGemini({ prompt: buildClosingPrompt(letter, previous), systemInstruction: CLOSING_SYSTEM_INSTRUCTION }))
  if (!closing) throw new Error('L’IA n’a pas proposé de formule. Réessayez.')
  return closing
}

// --- Lettre rédigée directement depuis une offre d'emploi (un seul appel d'IA) ---

const OFFER_EXCERPT_MAX = 4000

export const OFFER_LETTER_SYSTEM_INSTRUCTION = `${COVER_LETTER_SYSTEM_INSTRUCTION}
- Réponds seulement avec un objet JSON valide.`

/** Consigne : corps de la lettre + destinataire, adresse et référence lus dans l'annonce. */
export function buildOfferLetterPrompt(cvState, offer) {
  const letterPrompt = buildCoverLetterUserPrompt(cvState, {
    letterTemplateId: cvState.coverLetter?.letterTemplateId || cvState.selectedTemplate,
    jobTitle: offer.title || '',
    companyName: offer.company || '',
    jobDescription: [offer.city ? `Lieu : ${offer.city}` : '', String(offer.description || '').slice(0, OFFER_EXCERPT_MAX)].filter(Boolean).join('\n')
  })
  return `${letterPrompt}

Lis aussi l'annonce pour remplir l'en-tête de la lettre :
- companyName : le nom réel de l'entreprise qui recrute, tel qu'écrit dans l'annonce.
- recipientName : la personne à qui adresser la lettre, avec sa fonction (ex. « Monsieur le Directeur Général », « Madame Awa Ndi, Responsable RH »), seulement si l'annonce l'indique.
- recipientAddress : l'adresse postale ou la boîte postale de l'entreprise, seulement si l'annonce l'indique.
- jobReference : la référence de l'offre, seulement si l'annonce l'indique.
N'invente aucun destinataire, aucune adresse ni aucune référence : laisse "" si l'annonce ne les donne pas. Le titre du poste n'est pas une référence.

Réponds uniquement en JSON : {"companyName": "", "recipientName": "", "recipientAddress": "", "jobReference": "", "body": "corps de la lettre, paragraphes séparés par une ligne vide"}`
}

/** Lit la réponse JSON de l'IA ; lève une erreur si la lettre est vide. */
export function parseOfferLetter(text) {
  const result = parseJsonObject(text)
  const clean = (value) => (typeof value === 'string' ? value.trim() : '')
  const body = extractBodyFromAiResponse(clean(result.body)).trim()
  if (!body) throw new Error('L’IA n’a pas rédigé la lettre. Réessayez.')
  return {
    companyName: clean(result.companyName),
    recipientName: clean(result.recipientName),
    recipientAddress: clean(result.recipientAddress),
    jobReference: clean(result.jobReference),
    body
  }
}

const normalize = (value) => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const CIVILITIES = new Set(['monsieur', 'madame', 'mademoiselle', 'messieurs', 'mesdames'])
// Nom d'entreprise que les sites d'annonces mettent quand ils ne le connaissent pas.
const GENERIC_COMPANY = /^$|^(une |l'|l’)?entreprise\b|confidenti|anonyme|non (communiqu|precis)/

// L'IA peut inventer malgré la consigne : on ne garde que ce dont les mots figurent dans l'annonce.
function wordsInOffer(value, offerText) {
  const words = (normalize(value).match(/[a-z0-9]{3,}/g) || []).filter((word) => !CIVILITIES.has(word))
  return words.length > 0 && words.every((word) => offerText.includes(word))
}

/** Champs de la lettre à fusionner dans l'éditeur (signature, lieu, date et modèle ne changent pas). */
export function offerToLetterFields(offer, parsed) {
  const jobTitle = String(offer.title || '').trim()
  const offerText = normalize([offer.title, offer.company, offer.description].join('\n'))
  const company = String(offer.company || '').trim()
  const reference = normalize(parsed.jobReference)
  const keepReference = reference && offerText.includes(reference) && reference !== normalize(jobTitle)
  return {
    jobTitle,
    companyName: GENERIC_COMPANY.test(normalize(company)) && parsed.companyName && offerText.includes(normalize(parsed.companyName))
      ? parsed.companyName
      : company,
    jobDescription: String(offer.description || '').slice(0, OFFER_EXCERPT_MAX),
    jobReference: keepReference ? parsed.jobReference : '',
    recipientName: wordsInOffer(parsed.recipientName, offerText) ? parsed.recipientName : '',
    recipientAddress: wordsInOffer(parsed.recipientAddress, offerText) ? parsed.recipientAddress : '',
    subject: jobTitle ? `Candidature au poste de ${jobTitle}` : '',
    body: parsed.body
  }
}

export async function generateLetterForOffer(cvState, offer) {
  const response = await generateWithGemini({
    prompt: buildOfferLetterPrompt(cvState, offer),
    systemInstruction: OFFER_LETTER_SYSTEM_INSTRUCTION,
    maxOutputTokens: 2048,
    json: true
  })
  return offerToLetterFields(offer, parseOfferLetter(response))
}
