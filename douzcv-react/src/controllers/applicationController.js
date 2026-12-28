import { generateWithGemini } from './geminiController.js'
import { LETTER_STYLE } from '../models/redaction.js'

const stripHtml = (value = '') => value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

export function buildCandidateProfile(state) {
  const personalInfo = state.personalInfo || {}
  return {
    title: personalInfo.title || '',
    summary: stripHtml(personalInfo.summary || ''),
    experiences: (state.experiences || []).map((item) => ({
      title: item.title || '',
      company: item.company || '',
      description: stripHtml(item.description || ''),
      startDate: item.startDate || '',
      endDate: item.endDate || ''
    })),
    education: (state.education || []).map((item) => ({
      degree: item.degree || '',
      school: item.school || '',
      description: stripHtml(item.description || '')
    })),
    skills: state.skills || [],
    languages: (state.languages || []).map((item) => ({ name: item.name, level: item.level }))
  }
}

/** Extrait l'objet JSON d'une réponse IA (tolère un bloc Markdown ou du texte autour). */
export function parseJsonObject(text) {
  const cleaned = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try { return JSON.parse(cleaned.slice(start, end + 1)) } catch { /* message ci-dessous */ }
    }
    throw new Error('L’IA a renvoyé une réponse incomplète. Relancez l’évaluation.')
  }
}

/** Écarte les « liens de candidature » qui sont en fait des images d'annonce. */
export function usableApplyUrl(url) {
  if (!url || !/^https?:\/\//i.test(url)) return ''
  return /googleusercontent\.com|bp\.blogspot\.com|\.(png|jpe?g|jfif|gif|webp|svg)([?#]|$)/i.test(url) ? '' : url
}

/** Numéro WhatsApp d'une candidature (applyWhatsapp indique que applyPhone est joignable sur WhatsApp). */
export function whatsappNumberOf(application) {
  if (!application?.applyWhatsapp) return ''
  return typeof application.applyWhatsapp === 'string' ? application.applyWhatsapp : application.applyPhone || ''
}

/** Convertit une offre du tableau (API /api/jobs) en candidature suivie, contacts compris. */
export function jobToApplication(job) {
  return {
    title: job.title,
    company: job.company,
    city: job.city,
    url: job.url,
    source: job.source || '',
    contractType: job.contractType || '',
    publishedAt: job.publishedAt,
    description: job.description || `Poste de ${job.title}${job.company ? ` chez ${job.company}` : ''}.`,
    applyEmail: job.applyEmail || '',
    applyEmails: job.applyEmails || (job.applyEmail ? [job.applyEmail] : []),
    applyWhatsapp: Boolean(job.applyWhatsapp),
    applyPhone: job.applyPhone || '',
    applyUrl: usableApplyUrl(job.applyUrl),
    deadline: job.deadline || '',
    applyChannel: job.applyChannel || ''
  }
}

/** Adresses saisies (virgule, point-virgule, espace ou retour à la ligne), en minuscules et sans doublon. */
export const parseEmails = (text) => [...new Set(String(text || '').split(/[\s,;]+/).map((item) => item.trim().toLowerCase()).filter(Boolean))]

const WEBMAILS = /^(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|icloud|aol|proton|protonmail|gmx|mail)$/
/** Nom d'entreprise deviné depuis l'adresse : rh@orange.cm → « Orange » (rien pour une messagerie grand public). */
export function companyFromEmail(email) {
  const label = (String(email).split('@')[1] || '').split('.')[0]
  return label && !WEBMAILS.test(label) ? label.charAt(0).toUpperCase() + label.slice(1) : ''
}

const fullName = (personalInfo = {}) => `${personalInfo.firstName || ''} ${personalInfo.lastName || ''}`.trim()

/** Objet et message par défaut, utilisés si l'IA est indisponible. */
export function buildDefaultEmailDraft({ application, personalInfo = {}, withCoverLetter = false }) {
  const name = fullName(personalInfo) || 'Le candidat'
  const role = application.title || 'le poste proposé'
  const company = application.company ? ` au sein de ${application.company}` : ''
  const contact = [personalInfo.phone, personalInfo.email].filter(Boolean).join(' · ')
  return {
    subject: `Candidature – ${role}${application.company ? ` – ${application.company}` : ''}`,
    body: [
      'Madame, Monsieur,',
      '',
      `Je vous adresse ma candidature pour le poste de ${role}${company}.`,
      personalInfo.title ? `Mon métier : ${personalInfo.title}. J’aimerais l’exercer dans votre équipe, et vous montrer ce que j’y apporterais.` : 'J’aimerais rejoindre votre équipe, et vous montrer ce que j’y apporterais.',
      '',
      `Mon CV${withCoverLetter ? ' et ma lettre sont joints' : ' est joint'} à ce message. Je vous raconterai le reste de vive voix, au jour qui vous conviendra.`,
      '',
      'Veuillez agréer, Madame, Monsieur, mes salutations distinguées.',
      '',
      name,
      contact
    ].filter((line, index, lines) => !(line === '' && lines[index - 1] === '')).join('\n').trim()
  }
}

/** Rédige l'objet et le message d'envoi avec Gemini (l'utilisateur relit avant l'envoi). */
export async function draftApplicationEmail({ application, profile, personalInfo = {}, withCoverLetter = false }) {
  const prompt = `Rédige l'e-mail d'accompagnement d'une candidature (le CV est joint${withCoverLetter ? ', la lettre de motivation aussi' : ''}).
Contraintes : 90 à 150 mots, un ou deux faits du profil réellement liés à l'offre, mention des pièces jointes, courte formule de politesse, signature avec le nom ${fullName(personalInfo) || 'du candidat'}${personalInfo.phone ? `, le téléphone ${personalInfo.phone}` : ''}${personalInfo.email ? ` et l'e-mail ${personalInfo.email}` : ''}.
Réponds uniquement en JSON : {"subject": "objet court", "body": "message en texte brut avec des retours à la ligne"}.

PROFIL:
${JSON.stringify(profile)}

OFFRE:
Titre: ${application.title || ''}
Entreprise: ${application.company || ''}
Ville: ${application.city || 'Cameroun'}
Description:
${(application.description || '').slice(0, 4000)}`

  const response = await generateWithGemini({
    prompt,
    systemInstruction: `Tu écris les e-mails de candidature de personnes qui cherchent un emploi en Afrique francophone. Le recruteur doit avoir envie d'ouvrir le CV.\n\n${LETTER_STYLE}\n\nRéponds seulement avec un objet JSON valide.`,
    maxOutputTokens: 2048,
    json: true
  })
  const result = parseJsonObject(response)
  const body = String(result.body || '').trim()
  if (!body) throw new Error('L’IA n’a pas rédigé de message. Réessayez.')
  return { subject: String(result.subject || '').trim(), body }
}

export async function analyzeJobMatch({ application, profile }) {
  if (!application.description?.trim()) {
    throw new Error('Ajoutez le texte de l’offre avant de lancer l’analyse.')
  }

  const prompt = `Compare ce CV avec cette offre. N'invente aucune expérience, compétence ni qualification. Réponds uniquement en JSON valide, sans bloc Markdown, avec exactement ces clés : {"score": nombre de 0 à 100, "summary": texte court en français, "strengths": tableau de 3 à 5 correspondances, "gaps": tableau de compétences ou critères absents du CV, "suggestedTitle": titre professionnel conseillé, "suggestedSummary": résumé professionnel reformulé sans faits nouveaux, "suggestedSkills": tableau de compétences à mettre en avant, limitées strictement aux compétences déjà présentes dans le CV, "experienceRewrites": tableau d'objets {"index": nombre, "text": texte} qui reformulent uniquement les expériences fournies sans ajouter de fait. Si une valeur manque, renvoie une chaîne ou un tableau vide.\n\nBARÈME DU SCORE : le métier principal de l'offre compte le plus. 80-100 = même métier et la plupart des exigences présentes ; 60-79 = même métier ou métier très proche, quelques exigences secondaires manquantes ; 40-59 = compétences transférables (métier voisin) ; 20-39 = lien faible ; 0-19 = sans rapport. Les exigences secondaires manquantes (un logiciel, une tâche annexe) baissent le score de quelques points seulement. Juge sur le sens (« comptabilité » = « comptable » = « accounting »), pas sur les mots exacts.\n\nPROFIL CV:\n${JSON.stringify(profile)}\n\nOFFRE:\nTitre: ${application.title || ''}\nEntreprise: ${application.company || ''}\nLocalisation: ${application.city || 'Cameroun'}\nDescription:\n${application.description}`

  const response = await generateWithGemini({
    prompt,
    systemInstruction: 'Tu es un conseiller carrière précis et honnête. Évalue uniquement les éléments présents dans le CV fourni. Toute reformulation doit préserver strictement les faits et les chiffres. Réponds seulement avec un objet JSON valide en français.',
    maxOutputTokens: 4096,
    json: true
  })

  const result = parseJsonObject(response)
  const score = Number(result.score)
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    throw new Error('L’analyse a renvoyé un résultat invalide. Réessayez.')
  }

  return {
    score: Math.round(score),
    summary: String(result.summary || ''),
    strengths: Array.isArray(result.strengths) ? result.strengths.map(String) : [],
    gaps: Array.isArray(result.gaps) ? result.gaps.map(String) : [],
    suggestedTitle: String(result.suggestedTitle || ''),
    suggestedSummary: String(result.suggestedSummary || ''),
    suggestedSkills: Array.isArray(result.suggestedSkills)
      ? result.suggestedSkills.map(String).filter((skill) => profile.skills.some((existing) => existing.toLocaleLowerCase('fr') === skill.toLocaleLowerCase('fr')))
      : [],
    experienceRewrites: Array.isArray(result.experienceRewrites)
      ? result.experienceRewrites.filter((item) => Number.isInteger(item.index) && item.index >= 0 && item.index < profile.experiences.length && typeof item.text === 'string').map((item) => ({ index: item.index, text: item.text }))
      : [],
    analyzedAt: new Date().toISOString()
  }
}
