/**
 * Extraction de secours par Gemini, pour les annonces dont le contact n'a pas été trouvé
 * par les expressions régulières. Utilise le modèle serveur existant (clé GEMINI_API_KEY).
 * La réponse est revalidée avec les mêmes règles que l'extraction classique.
 */
import { generateText } from '../models/gemini.model.js'
import { extractEmails, extractMobiles } from './extract.js'

const SYSTEM_INSTRUCTION = `Tu extrais les moyens de candidature d'une offre d'emploi camerounaise.
Réponds uniquement avec un objet JSON valide, sans texte autour, de la forme :
{"email": string|null, "phone": string|null, "whatsapp": boolean, "applyUrl": string|null, "deadline": "AAAA-MM-JJ"|null}
N'invente rien : si une information n'est pas écrite dans l'annonce, mets null.`

export async function extractWithGemini(offer) {
  const prompt = `Titre : ${offer.title}\nEntreprise : ${offer.company || 'non précisée'}\nPubliée le : ${offer.publishedAt}\n\nAnnonce :\n${offer.description.slice(0, 4000)}`
  const { text } = await generateText({ prompt, systemInstruction: SYSTEM_INSTRUCTION })
  const json = JSON.parse((text.match(/\{[\s\S]*\}/) || ['{}'])[0])

  const email = json.email ? extractEmails(String(json.email))[0] || null : null
  const mobile = json.phone ? extractMobiles(`tél ${json.phone}`)[0] || null : null
  const applyUrl = typeof json.applyUrl === 'string' && /^https?:\/\//.test(json.applyUrl) ? json.applyUrl : null
  const deadline = typeof json.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(json.deadline) ? json.deadline : null
  const whatsapp = Boolean(mobile && json.whatsapp)

  if (!email && !mobile && !applyUrl && !deadline) return null
  return {
    applyEmail: email || offer.applyEmail,
    applyPhone: mobile?.phone || offer.applyPhone,
    applyWhatsapp: whatsapp || offer.applyWhatsapp,
    applyUrl: applyUrl || offer.applyUrl,
    deadline: deadline || offer.deadline,
    applyChannel: email ? 'email' : whatsapp ? 'whatsapp' : offer.applyChannel
  }
}
