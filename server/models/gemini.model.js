/**
 * Génération de texte avec l'API Gemini (offre gratuite de Google AI Studio).
 * - Clé lue côté serveur uniquement (GEMINI_API_KEY), envoyée dans l'en-tête x-goog-api-key
 *   (compatible avec les nouvelles clés « AQ. »).
 * - Modèles « Flash-Lite » en priorité : ce sont ceux qui ont le plus de quota gratuit et qui
 *   restent disponibles pour les nouveaux comptes (gemini-2.5-* ne l'est plus).
 * - Délai maximal par modèle, et mémorisation du dernier modèle qui a répondu.
 */

import { CV_STYLE } from '../../douzcv-react/src/models/redaction.js'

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

// La voix arrive par petits morceaux, plusieurs par minute. Les « Flash-Lite » répondent vite et ont le plus de quota ;
// « Flash » comprend un peu mieux, mais n'a que 20 demandes gratuites par jour pour toute l'application : il passe en dernier.
// Le premier a moins de temps pour répondre : la personne attend devant son écran.
const LISTENING_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.8-flash']
const LISTENING_TIMEOUT_MS = 12000

const DEFAULT_SYSTEM_INSTRUCTION = `Tu écris des CV. Réponds seulement avec le texte à insérer dans le CV, sans introduction ni conclusion.

${CV_STYLE}`

let modelsCache = { at: 0, models: [] }
let lastWorkingModel = ''

function httpError(status, message) {
  return Object.assign(new Error(message), { status })
}

// Appel JSON avec délai maximal ; ne lève jamais d'erreur (504 si délai dépassé, 502 si réseau).
async function fetchJson(url, headers, body, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { ...headers, 'Content-Type': 'application/json' },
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

function callGemini(path, apiKey, body, timeoutMs) {
  return fetchJson(`${GEMINI_API_URL}${path}`, { 'x-goog-api-key': apiKey }, body, timeoutMs)
}

const clampTokens = (value) => Math.min(Math.max(Number(value) || 1200, 256), 8192)

/**
 * Appel d'une API compatible OpenAI (Groq, OpenRouter). Seul `message.content` est lu :
 * le champ `reasoning` des modèles qui réfléchissent n'est jamais renvoyé.
 * @param {{ name: string, url: string, apiKey: string, headers?: object }} provider
 * @returns {Promise<{ status: number, text: string }>}
 */
export async function callOpenAiCompatible(provider, { model, prompt, systemInstruction, maxOutputTokens = 1200, json = false }) {
  const { status, data } = await fetchJson(provider.url, { ...provider.headers, Authorization: `Bearer ${provider.apiKey}` }, {
    model,
    messages: [
      { role: 'system', content: systemInstruction || DEFAULT_SYSTEM_INSTRUCTION },
      { role: 'user', content: prompt }
    ],
    temperature: json ? 0.2 : 0.6,
    max_tokens: clampTokens(maxOutputTokens),
    ...(json ? { response_format: { type: 'json_object' } } : {})
  })
  const content = data?.choices?.[0]?.message?.content
  return { status, text: typeof content === 'string' ? content.trim() : '' }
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

// Relais quand Gemini échoue, dans cet ordre. Un fournisseur sans clé est sauté.
const FALLBACK_PROVIDERS = [
  { name: 'groq', url: 'https://api.groq.com/openai/v1/chat/completions', keyVar: 'GROQ_API_KEY', modelVar: 'GROQ_MODEL', models: ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile'] },
  // Valeurs fixes : aucune donnée de l'utilisateur dans ces en-têtes.
  { name: 'openrouter', url: 'https://openrouter.ai/api/v1/chat/completions', keyVar: 'OPENROUTER_API_KEY', modelVar: 'OPENROUTER_MODEL', models: ['openrouter/free'], headers: { 'HTTP-Referer': 'https://douzcv.vercel.app', 'X-Title': 'douzCv' } }
]

export function resetAiStateForTests() {
  modelsCache = { at: 0, models: [] }
  lastWorkingModel = ''
}

// Essaie les modèles Gemini ; renvoie le texte, ou la raison de l'échec sans lever d'erreur.
async function tryGemini(apiKey, { prompt, systemInstruction, maxOutputTokens, json, audio }) {
  let models
  try {
    models = await availableModels(apiKey)
  } catch {
    return { failure: 'refused' }
  }
  // Le dernier modèle qui a fonctionné est essayé en premier.
  const ordered = audio ? LISTENING_MODELS.filter((name) => models.includes(name)) : lastWorkingModel ? [lastWorkingModel, ...models.filter((name) => name !== lastWorkingModel)] : models
  let failure = 'down'

  for (const model of ordered) {
    const { status, data } = await callGemini(`/${model}:generateContent`, apiKey, {
      contents: [{ role: 'user', parts: [...(audio ? [{ inlineData: audio }] : []), { text: prompt }] }],
      systemInstruction: { parts: [{ text: systemInstruction || DEFAULT_SYSTEM_INSTRUCTION }] },
      generationConfig: {
        // Plus déterministe pour les réponses structurées (scores, analyses), fidèle pour une voix à écrire
        temperature: audio ? 0 : json ? 0.2 : 0.6,
        maxOutputTokens: clampTokens(maxOutputTokens),
        ...(json ? { responseMimeType: 'application/json' } : {})
      }
    }, audio && model === ordered[0] ? LISTENING_TIMEOUT_MS : undefined)

    // Les parties « pensée » des modèles qui réfléchissent ne font pas partie de la réponse.
    const text = (data?.candidates?.[0]?.content?.parts || [])
      .filter((part) => !part.thought && typeof part.text === 'string')
      .map((part) => part.text).join('').trim()
    if (status === 200 && text) {
      if (!audio) lastWorkingModel = model
      return { text, model }
    }
    if (model === lastWorkingModel) lastWorkingModel = ''
    // Clé refusée : inutile d'essayer les autres modèles.
    if (status === 401 || status === 403) return { failure: 'refused' }
    // Délai dépassé : Gemini ne répond plus, inutile d'attendre 20 s par modèle avant le relais.
    if (status === 504 && !audio) return { failure: 'down' }
    if (status === 429) failure = 'quota'
  }
  return { failure }
}

// Essaie chaque modèle d'un fournisseur de relais (un 404 = modèle retiré : on passe au suivant).
async function tryOpenAiCompatible(provider, options) {
  let failure = 'down'
  for (const model of provider.models) {
    const { status, text } = await callOpenAiCompatible(provider, { ...options, model })
    if (status === 200 && text) return { text, model }
    if (status === 401 || status === 403) return { failure: 'refused' }
    if (status === 429) failure = 'quota'
  }
  return { failure }
}

/**
 * Génère un texte avec Gemini, puis, s'il échoue, avec Groq et OpenRouter (s'ils ont une clé).
 * @param {{ prompt: string, systemInstruction?: string, maxOutputTokens?: number, json?: boolean, audio?: { mimeType: string, data: string } }} options
 *   maxOutputTokens : longueur maximale de la réponse (256 à 8192) ; json : réponse JSON stricte ;
 *   audio : enregistrement en base64, que seul Gemini sait écouter (pas de relais).
 * @returns {Promise<{ text: string, model: string, provider: 'gemini' | 'groq' | 'openrouter' }>}
 * @throws {Error} avec une propriété `status` HTTP
 */
export async function generateText({ prompt, systemInstruction, maxOutputTokens = 1200, json = false, audio }) {
  const options = { prompt, systemInstruction, maxOutputTokens, json, audio }
  const geminiKey = process.env.GEMINI_API_KEY
  const relays = (audio ? [] : FALLBACK_PROVIDERS)
    .filter((provider) => process.env[provider.keyVar])
    .map((provider) => ({
      ...provider,
      apiKey: process.env[provider.keyVar],
      models: process.env[provider.modelVar] ? [process.env[provider.modelVar]] : provider.models
    }))
  if (!geminiKey && !relays.length) {
    throw httpError(503, 'Assistant IA non configuré : ajoutez GEMINI_API_KEY dans le .env à la racine (ou dans les variables Vercel).')
  }

  let previous = { name: 'gemini', failure: 'no_key' }
  if (geminiKey) {
    const result = await tryGemini(geminiKey, options)
    if (result.text) return { ...result, provider: 'gemini' }
    previous.failure = result.failure
  }
  const failures = [previous.failure]

  for (const provider of relays) {
    // Jamais le texte de l'utilisateur dans le journal.
    console.info(JSON.stringify({ type: 'ai', event: 'ai_fallback', from: previous.name, to: provider.name, reason: previous.failure }))
    const result = await tryOpenAiCompatible(provider, options)
    if (result.text) return { ...result, provider: provider.name }
    previous = { name: provider.name, failure: result.failure }
    failures.push(result.failure)
  }

  if (failures.includes('quota')) {
    throw httpError(429, 'Quota de l’assistant IA atteint pour le moment. Réessayez un peu plus tard.')
  }
  // Sans relais, l'administrateur garde le message qui lui dit quoi réparer.
  if (!relays.length && previous.failure === 'refused') {
    throw httpError(503, 'La clé Gemini est refusée par Google. Créez une nouvelle clé sur https://aistudio.google.com/apikey et mettez-la dans GEMINI_API_KEY.')
  }
  throw httpError(502, 'L’assistant IA est momentanément indisponible. Réessayez dans un instant.')
}
