import { test, mock, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { callOpenAiCompatible, createVoiceToken, generateText, resetAiStateForTests } from './gemini.model.js'

const reply = (status, body) => ({ status, json: async () => body })
const KEYS = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'OPENROUTER_API_KEY', 'GROQ_MODEL', 'OPENROUTER_MODEL']
const savedEnv = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]))

afterEach(() => {
  mock.restoreAll()
  resetAiStateForTests()
  for (const key of KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key]
    else process.env[key] = savedEnv[key]
  }
})

// Pose les clés demandées (les autres sont retirées) et simule chaque fournisseur selon l'URL.
function setup(keys, { gemini = 200, geminiText = 'de Gemini', groq = 200, openrouter = 200 } = {}) {
  for (const key of KEYS) delete process.env[key]
  Object.assign(process.env, keys)
  const calls = []
  mock.method(console, 'info', () => {})
  mock.method(globalThis, 'fetch', async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : null
    calls.push({ url, body })
    const ok = (text) => ({ choices: [{ message: { content: text } }] })
    if (url.includes('?pageSize=')) {
      return reply(200, { models: [{ name: 'models/gemini-flash-lite-latest', supportedGenerationMethods: ['generateContent'] }] })
    }
    if (url.includes('googleapis')) {
      const status = typeof gemini === 'function' ? gemini(body) : gemini
      return reply(status, status === 200 ? { candidates: [{ content: { parts: [{ text: geminiText }] } }] } : {})
    }
    if (url.includes('api.groq.com')) {
      const status = typeof groq === 'function' ? groq(body) : groq
      return reply(status, status === 200 ? ok(`de Groq (${body.model})`) : {})
    }
    if (url.includes('openrouter.ai')) return reply(openrouter, openrouter === 200 ? ok('de OpenRouter') : {})
    throw new Error(`URL inattendue : ${url}`)
  })
  return calls
}

const ALL = { GEMINI_API_KEY: 'g', GROQ_API_KEY: 'q', OPENROUTER_API_KEY: 'o' }

test('Gemini en quota → Groq répond', async () => {
  setup(ALL, { gemini: 429 })
  const result = await generateText({ prompt: 'mon CV privé' })
  assert.equal(result.provider, 'groq')
  assert.equal(result.text, 'de Groq (openai/gpt-oss-120b)')
  const logs = console.info.mock.calls.map((call) => call.arguments[0])
  assert.ok(logs.some((line) => JSON.parse(line).event === 'ai_fallback' && JSON.parse(line).from === 'gemini' && JSON.parse(line).to === 'groq'))
  assert.ok(logs.every((line) => !line.includes('mon CV privé')))
})

test('sans clé Groq → OpenRouter', async () => {
  const calls = setup({ GEMINI_API_KEY: 'g', OPENROUTER_API_KEY: 'o' }, { gemini: 429 })
  const result = await generateText({ prompt: 'P' })
  assert.equal(result.provider, 'openrouter')
  assert.equal(result.model, 'openrouter/free')
  assert.ok(calls.every((call) => !call.url.includes('api.groq.com')))
})

test('tous en quota → 429', async () => {
  setup(ALL, { gemini: 429, groq: 429, openrouter: 429 })
  await assert.rejects(generateText({ prompt: 'P' }), (error) => error.status === 429 && !/groq|openrouter/i.test(error.message))
})

test('une voix : envoyée à Gemini avec la consigne, jamais aux relais', async () => {
  const audio = { mimeType: 'audio/webm', data: 'AAAA' }
  const calls = setup(ALL)
  assert.equal((await generateText({ prompt: 'P', audio })).provider, 'gemini')
  assert.deepEqual(calls.at(-1).body.contents[0].parts, [{ inlineData: audio }, { text: 'P' }])

  mock.restoreAll()
  const failed = setup(ALL, { gemini: 429 })
  await assert.rejects(generateText({ prompt: 'P', audio }), (error) => error.status === 429)
  assert.ok(failed.every(({ url }) => url.includes('googleapis')))
})

test('une voix : le modèle léger d’abord, l’autre s’il est surchargé', async () => {
  const names = ['gemini-3.8-flash', 'gemini-flash-lite-latest']
  const models = { models: names.map((name) => ({ name: `models/${name}`, supportedGenerationMethods: ['generateContent'] })) }
  const tried = []
  setup({ GEMINI_API_KEY: 'g' })
  mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('?pageSize=')) return reply(200, models)
    if (url.endsWith('/interactions')) return reply(503, {}) // le modèle spécialisé est en panne
    tried.push(names.find((name) => url.includes(`${name}:`)))
    return tried.length === 1 ? reply(503, {}) : reply(200, { candidates: [{ content: { parts: [{ text: 'Bonjour' }] } }] })
  })
  assert.equal((await generateText({ prompt: 'P', audio: { mimeType: 'audio/mp4', data: 'AAAA' } })).model, 'gemini-3.8-flash')
  assert.deepEqual(tried, ['gemini-flash-lite-latest', 'gemini-3.8-flash'])
})

test('Gemini 200 vide → relais', async () => {
  setup(ALL, { geminiText: '  ' })
  const result = await generateText({ prompt: 'P' })
  assert.equal(result.provider, 'groq')
})

test('Gemini délai dépassé → relais sans attendre les autres modèles Gemini', async () => {
  const calls = setup(ALL)
  globalThis.fetch.mock.mockImplementation(async (url, init) => {
    calls.push({ url })
    if (url.includes('?pageSize=')) {
      return reply(200, { models: ['gemini-flash-lite-latest', 'gemini-flash-latest'].map((name) => ({ name: `models/${name}`, supportedGenerationMethods: ['generateContent'] })) })
    }
    if (url.includes('googleapis')) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    return reply(200, { choices: [{ message: { content: 'de Groq' } }] })
  })
  const result = await generateText({ prompt: 'P' })
  assert.equal(result.provider, 'groq')
  assert.equal(calls.filter((call) => call.url.includes(':generateContent')).length, 1)
})

test('modèle Groq retiré → modèle suivant', async () => {
  const calls = setup(ALL, { gemini: 429, groq: (body) => (body.model === 'openai/gpt-oss-120b' ? 404 : 200) })
  const result = await generateText({ prompt: 'P' })
  assert.equal(result.provider, 'groq')
  assert.equal(result.model, 'llama-3.3-70b-versatile')
  assert.deepEqual(calls.filter((call) => call.url.includes('api.groq.com')).map((call) => call.body.model), ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile'])
})

test('aucun fournisseur → 503', async () => {
  const calls = setup({})
  await assert.rejects(generateText({ prompt: 'P' }), (error) => error.status === 503)
  assert.equal(calls.length, 0)
})

test('Gemini OK → pas de relais', async () => {
  const calls = setup(ALL)
  const result = await generateText({ prompt: 'P' })
  assert.deepEqual(result, { text: 'de Gemini', model: 'gemini-flash-lite-latest', provider: 'gemini' })
  assert.ok(calls.every((call) => call.url.includes('googleapis')))
})

test('callOpenAiCompatible envoie le bon corps et lit content', async () => {
  const calls = []
  mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, init })
    return reply(200, { choices: [{ message: { content: ' Bonjour ', reasoning: 'secret' } }] })
  })
  const provider = { name: 'groq', url: 'https://example.test/chat', apiKey: 'k' }

  const result = await callOpenAiCompatible(provider, { model: 'm', prompt: 'P', systemInstruction: 'S', maxOutputTokens: 1200 })
  assert.deepEqual(result, { status: 200, text: 'Bonjour' })
  assert.equal(calls[0].url, 'https://example.test/chat')
  assert.equal(calls[0].init.headers.Authorization, 'Bearer k')
  const body = JSON.parse(calls[0].init.body)
  assert.equal(body.model, 'm')
  assert.deepEqual(body.messages[0], { role: 'system', content: 'S' })
  assert.deepEqual(body.messages[1], { role: 'user', content: 'P' })
  assert.equal(body.max_tokens, 1200)
  assert.equal(body.response_format, undefined)

  await callOpenAiCompatible(provider, { model: 'm', prompt: 'P', systemInstruction: 'S', json: true })
  const jsonBody = JSON.parse(calls[1].init.body)
  assert.deepEqual(jsonBody.response_format, { type: 'json_object' })
  assert.equal(jsonBody.temperature, 0.2)
})

test('callOpenAiCompatible : erreur réseau → 502, délai → 504', async () => {
  const provider = { name: 'groq', url: 'https://example.test/chat', apiKey: 'k' }
  mock.method(globalThis, 'fetch', async () => { throw new TypeError('fetch failed') })
  assert.deepEqual(await callOpenAiCompatible(provider, { model: 'm', prompt: 'P' }), { status: 502, text: '' })
  mock.restoreAll()
  mock.method(globalThis, 'fetch', async () => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }) })
  assert.deepEqual(await callOpenAiCompatible(provider, { model: 'm', prompt: 'P' }), { status: 504, text: '' })
})

test('voix enregistrée : le modèle spécialisé d’abord, les autres s’il est en panne', async () => {
  const calls = setup({ GEMINI_API_KEY: 'k' })
  let answer = [200, { status: 'completed', steps: [{ content: [{ text: 'Je suis à New-Bell.' }] }] }]
  const others = globalThis.fetch
  mock.method(globalThis, 'fetch', async (url, init) => (url.endsWith('/interactions') ? (calls.push({ url, body: JSON.parse(init.body) }), reply(...answer)) : others(url, init)))
  mock.method(console, 'warn', () => {})
  const audio = { mimeType: 'audio/webm', data: 'AAAA' }
  assert.equal((await generateText({ prompt: 'P', audio, vocabulary: ['New-Bell'] })).text, 'Je suis à New-Bell.')
  assert.deepEqual(calls.at(-1).body.generation_config.transcription_config.custom_vocabulary, ['New-Bell'])
  answer = [200, { status: 'completed', steps: [] }]
  assert.equal((await generateText({ prompt: 'P', audio })).text, '[rien]')
  answer = [429, {}]
  assert.equal((await generateText({ prompt: 'P', audio })).text, 'de Gemini')
  // Relecture : un modèle moins juste ne corrige pas un texte déjà écrit.
  await assert.rejects(generateText({ prompt: 'P', audio, reread: true }), (error) => error.status === 503)
})

test('écoute en direct : jeton à usage unique, limité à ces réglages, sans notre clé', async () => {
  process.env.GEMINI_API_KEY = 'secret'
  let sent
  mock.method(globalThis, 'fetch', async (url, init) => { sent = JSON.parse(init.body); return { ok: true, status: 200, json: async () => ({ name: 'auth_tokens/x' }) } })
  const given = await createVoiceToken(['Camtel'], Date.parse('2026-12-30T10:00:00Z'))
  assert.equal(given.token, 'auth_tokens/x')
  assert.doesNotMatch(JSON.stringify(given), /secret/)
  assert.deepEqual([sent.uses, sent.newSessionExpireTime, sent.expireTime], [1, '2026-12-30T10:01:00.000Z', '2026-12-30T10:07:00.000Z'])
  assert.deepEqual(sent.bidiGenerateContentSetup, given.setup)
  mock.method(console, 'warn', () => {})
  mock.method(globalThis, 'fetch', async () => { throw new Error('réseau') })
  await assert.rejects(createVoiceToken([]), (error) => error.status === 502)
})
