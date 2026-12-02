/**
 * Génère la voix de Léon pour la première note du guide (voir VOICED_STEPS), avec Gemini TTS (offre gratuite).
 *
 *   npm run voice:guide            → génère la voix si elle manque ou si son texte a changé
 *   npm run voice:guide -- --force → la régénère dans tous les cas
 *
 * Les textes viennent de douzcv-react/src/models/guideTours.js. Chaque étape devient un MP3 dans
 * douzcv-react/public/guide/voix/ ; manifest.json associe chaque étape à son fichier, sa durée et
 * l'empreinte de son texte (une étape dont le texte change est régénérée automatiquement).
 * La voix est produite une seule fois ici : les visiteurs téléchargent juste les MP3,
 * sans aucun appel à Gemini. Pour changer de voix ou de service plus tard, seul ce script change.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Mp3Encoder } from '@breezystack/lamejs'
import { TOURS } from '../../douzcv-react/src/models/guideTours.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const OUT_DIR = path.join(ROOT, 'douzcv-react/public/guide/voix')
const MANIFEST = path.join(OUT_DIR, 'manifest.json')

// Un seul modèle et une seule voix : toutes les étapes ont exactement le même timbre
// (changer de modèle en cours de route changeait la voix d'une étape à l'autre).
const MODEL = 'gemini-3.8-flash-tts'
const VOICE = 'Achird' // voix d'homme, chaleureuse et amicale
const BITRATE = 48

// Seul le texte de l'étape est envoyé : une consigne de style ajoutée au texte était lue à voix haute.
// Prononciation : orthographe « parlée » de quelques mots (le texte affiché ne change pas).
const PRONUNCIATION = [
  [/\bDouz\s?CV\b/gi, 'Douz CV'],
  [/\bl[’']IA\b/g, 'l’I.A.'],
  [/\bIA\b/g, 'I.A.'],
  [/\bPDF\b/g, 'P.D.F.'],
  [/\s*\(\.docx\)/g, ''],
  [/«\s*|\s*»/g, '"']
]
const spoken = (text) => PRONUNCIATION.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), text)

class DailyQuotaError extends Error {}

const force = process.argv.includes('--force')
const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice(7) // ex. --only=bienvenue-01
const apiKey = process.env.GEMINI_API_KEY
if (!apiKey) { console.error('GEMINI_API_KEY manquante (lancer avec --env-file=.env).'); process.exit(1) }

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const hashOf = (text) => crypto.createHash('sha1').update(`${MODEL}|${VOICE}|${spoken(text)}`).digest('hex').slice(0, 12)

// Audio renvoyé par Gemini : WAV, ou PCM 16 bits brut (« audio/L16;rate=24000 »).
function toPcm(base64, mimeType) {
  const buffer = Buffer.from(base64, 'base64')
  if (buffer.toString('ascii', 0, 4) === 'RIFF') {
    let offset = 12
    let sampleRate = 24000
    while (offset + 8 <= buffer.length) {
      const id = buffer.toString('ascii', offset, offset + 4)
      const size = buffer.readUInt32LE(offset + 4)
      if (id === 'fmt ') sampleRate = buffer.readUInt32LE(offset + 12)
      if (id === 'data') return { sampleRate, samples: new Int16Array(buffer.buffer.slice(buffer.byteOffset + offset + 8, buffer.byteOffset + offset + 8 + size)) }
      offset += 8 + size + (size % 2)
    }
    throw new Error('WAV sans données audio')
  }
  const rate = Number(/rate=(\d+)/.exec(mimeType || '')?.[1] || 24000)
  return { sampleRate: rate, samples: new Int16Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length)) }
}

// Silence retiré au début et à la fin (la voix démarre tout de suite).
function trimSilence(samples, sampleRate) {
  const threshold = 400
  let start = 0
  let end = samples.length - 1
  while (start < end && Math.abs(samples[start]) < threshold) start += 1
  while (end > start && Math.abs(samples[end]) < threshold) end -= 1
  const pad = Math.round(sampleRate * 0.06)
  return samples.subarray(Math.max(0, start - pad), Math.min(samples.length, end + pad))
}

function toMp3(samples, sampleRate) {
  const encoder = new Mp3Encoder(1, sampleRate, BITRATE)
  const chunks = []
  for (let i = 0; i < samples.length; i += 1152) {
    const chunk = encoder.encodeBuffer(samples.subarray(i, i + 1152))
    if (chunk.length) chunks.push(Buffer.from(chunk))
  }
  const last = encoder.flush()
  if (last.length) chunks.push(Buffer.from(last))
  return Buffer.concat(chunks)
}

async function speak(text) {
  let lastError = null
  const model = MODEL
  {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: spoken(text) }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } }
          }
        })
      })
      const json = await response.json().catch(() => ({}))
      const audio = json.candidates?.[0]?.content?.parts?.find((part) => part.inlineData)?.inlineData
      if (response.ok && audio) return { ...audio, model }
      lastError = new Error(`${model} → ${response.status} ${json.error?.message?.slice(0, 160) || 'sans audio'}`)
      // Quota du jour épuisé : on s'arrête (relancer demain, la génération reprend où elle en était).
      if (response.status === 429 && /per day|PerDay/i.test(json.error?.message || '')) throw new DailyQuotaError(lastError.message)
      // Quota par minute ou serveur surchargé : on attend un peu et on réessaie.
      if (response.status === 429 || response.status >= 500) { await sleep(20000 * (attempt + 1)); continue }
      break
    }
  }
  throw lastError
}

const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {}
fs.mkdirSync(OUT_DIR, { recursive: true })

// Étapes qui ont une vraie voix : seulement l'accueil de la visite complète (la toute première
// note du guide). Les autres étapes gardent les effets sonores et la voix inventée de Léon.
const VOICED_STEPS = new Set(['bienvenue-01'])

const jobs = []
for (const tour of TOURS) {
  tour.steps({}).forEach((step, index) => {
    const key = `${tour.id}-${String(index + 1).padStart(2, '0')}`
    if (VOICED_STEPS.has(key)) jobs.push({ key, text: step.text, hash: hashOf(step.text) })
  })
}

let done = 0
let failed = 0
let upToDate = 0
for (const job of jobs) {
  const current = manifest[job.key]
  if (only && !job.key.startsWith(only)) continue
  if (!force && current?.hash === job.hash && fs.existsSync(path.join(OUT_DIR, current.file))) { upToDate += 1; continue }
  try {
    const audio = await speak(job.text)
    const { sampleRate, samples } = toPcm(audio.data, audio.mimeType)
    const trimmed = trimSilence(samples, sampleRate)
    const file = `${job.key}.mp3`
    fs.writeFileSync(path.join(OUT_DIR, file), toMp3(trimmed, sampleRate))
    manifest[job.key] = { file, hash: job.hash, duration: Number((trimmed.length / sampleRate).toFixed(2)) }
    fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)
    done += 1
    console.log(`✓ ${job.key} (${manifest[job.key].duration} s, ${audio.model})`)
  } catch (error) {
    failed += 1
    console.log(`✗ ${job.key} : ${error.message}`)
    if (error instanceof DailyQuotaError) { console.log('Quota du jour atteint : relancez demain, la génération reprendra ici.'); break }
  }
  await sleep(1500)
}

// Fichiers d'étapes qui n'existent plus.
const keys = new Set(jobs.map((job) => job.key))
for (const key of Object.keys(manifest)) {
  if (keys.has(key)) continue
  fs.rmSync(path.join(OUT_DIR, manifest[key].file), { force: true })
  delete manifest[key]
}
fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`\n${done} générée(s), ${failed} en échec, ${upToDate} déjà à jour.`)
