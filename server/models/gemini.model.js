/**
 * Génération de texte avec l'API Gemini (offre gratuite de Google AI Studio).
 * - Clé lue côté serveur uniquement (GEMINI_API_KEY), envoyée dans l'en-tête x-goog-api-key
 *   (compatible avec les nouvelles clés « AQ. »).
 * - Modèles « Flash-Lite » en priorité : ce sont ceux qui ont le plus de quota gratuit et qui
 *   restent disponibles pour les nouveaux comptes (gemini-2.5-* ne l'est plus).
 * - Délai maximal par modèle, et mémorisation du dernier modèle qui a répondu.
 */

const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
const REQUEST_TIMEOUT_MS = 20000
const MODELS_CACHE_TTL_MS = 60 * 60 * 1000

const PREFERRED_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-3.8-flash',
  'gemini-3.5-flash'
]

const DEFAULT_SYSTEM_INSTRUCTION = `Tu es un expert mondial en recrutement et optimisation de CV.
Réponds directement avec le texte final prêt à être inséré dans le CV, sans introduction ni conclusion.
Utilise un français professionnel, précis et orienté résultats.`

let modelsCache = { at: 0, models: [] }
let lastWorkingModel = ''

function httpError(status, message) {
  return Object.assign(new Error(message), { status })
}

async function callGemini(path, apiKey, body) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(`${GEMINI_API_URL}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    })
    return { status: response.status, data: await response.json().catch(() => ({})) }
  } catch (error) {
    return { status: error.name === 'AbortError' ? 504 : 502, data: { error: { message: error.name === 'AbortError' ? 'délai dépassé' : error.message } } }
  } finally {
    clearTimeout(timeout)
  }
}

// Modèles texte disponibles pour cette clé, dans l'ordre de préférence.
async function availableModels(apiKey) {
  if (modelsCache.models.length && Date.now() - modelsCache.at < MODELS_CACHE_TTL_MS) return modelsCache.models

  const { status, data } = await callGemini('?pageSize=200', apiKey)
  if (status === 400 || status === 401 || status === 403) {
    throw httpError(503, 'La clé Gemini est refusée par Google. Créez une nouvelle clé sur https://aistudio.google.com/apikey et mettez-la dans GEMINI_API_KEY.')
  }
  const names = (data.models || [])
    .filter((model) => model.supportedGenerationMethods?.includes('generateContent'))
    .map((model) => model.name.replace(/^models\//, ''))
    .filter((name) => /flash/.test(name) && !/(tts|audio|image|omni|preview|2\.0|2\.5)/i.test(name))

  const models = [...PREFERRED_MODELS.filter((name) => names.includes(name)), ...names.filter((name) => !PREFERRED_MODELS.includes(name))]
  modelsCache = { at: Date.now(), models: models.length ? models : PREFERRED_MODELS }
  return modelsCache.models
}

/**
 * Génère un texte avec le premier modèle Gemini disponible.
 * @param {{ prompt: string, systemInstruction?: string, maxOutputTokens?: number, json?: boolean }} options
 *   maxOutputTokens : longueur maximale de la réponse (256 à 8192) ; json : réponse JSON stricte.
 * @returns {Promise<{ text: string, model: string }>}
 * @throws {Error} avec une propriété `status` HTTP
 */
export async function generateText({ prompt, systemInstruction, maxOutputTokens = 1200, json = false }) {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw httpError(503, 'Assistant IA non configuré : ajoutez GEMINI_API_KEY dans le .env à la racine (ou dans les variables Vercel).')
  }

  const models = await availableModels(apiKey)
  // Le dernier modèle qui a fonctionné est essayé en premier.
  const ordered = lastWorkingModel ? [lastWorkingModel, ...models.filter((name) => name !== lastWorkingModel)] : models

  let quotaReached = false
  let lastError = 'Aucun modèle Gemini n’a répondu.'

  for (const model of ordered) {
    const { status, data } = await callGemini(`/${model}:generateContent`, apiKey, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      systemInstruction: { parts: [{ text: systemInstruction || DEFAULT_SYSTEM_INSTRUCTION }] },
      generationConfig: {
        // Plus déterministe pour les réponses structurées (scores, analyses)
        temperature: json ? 0.2 : 0.6,
        maxOutputTokens: Math.min(Math.max(Number(maxOutputTokens) || 1200, 256), 8192),
        ...(json ? { responseMimeType: 'application/json' } : {})
      }
    })

    // Les parties « pensée » des modèles qui réfléchissent ne font pas partie de la réponse.
    const text = (data?.candidates?.[0]?.content?.parts || [])
      .filter((part) => !part.thought && typeof part.text === 'string')
      .map((part) => part.text).join('').trim()
    if (status === 200 && text) {
      lastWorkingModel = model
      return { text, model }
    }

    lastError = data?.error?.message || `HTTP ${status}`
    if (status === 429) quotaReached = true
    // Clé refusée : inutile d'essayer les autres modèles.
    if (status === 401 || status === 403) {
      throw httpError(503, 'La clé Gemini est refusée par Google. Vérifiez GEMINI_API_KEY.')
    }
    if (model === lastWorkingModel) lastWorkingModel = ''
  }

  if (quotaReached) {
    throw httpError(429, 'Quota gratuit de l’assistant IA atteint pour aujourd’hui. Réessayez plus tard (le quota Gemini se renouvelle chaque jour).')
  }
  throw httpError(502, `L’assistant IA est momentanément indisponible (${lastError}). Réessayez dans un instant.`)
}
