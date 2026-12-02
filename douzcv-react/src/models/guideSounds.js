/**
 * Effets sonores doux du guide, synthétisés avec WebAudio (aucun fichier à charger).
 *  - appear  : Léon apparaît à l’ouverture du guide (petit « pop », puis il salue : « Hé-ho ! »)
 *  - thread  : le fil se tend vers la note suivante (souffle léger qui monte)
 *  - land    : la nouvelle note se pose et la punaise se plante (« toc » feutré)
 *  - speak   : Léon parle pendant que le texte s’écrit (syllabes inventées, voix d’homme)
 *  - success : guide terminé (petit carillon)
 *  - close   : guide fermé avant la fin (deux notes qui descendent)
 * Le son peut être coupé depuis le guide ; le choix est mémorisé dans le navigateur.
 */

const STORAGE_KEY = 'douzcv:guide:son'
const MASTER_VOLUME = 0.55

let ctx = null
let master = null
let noiseBuffer = null
let muted = readMuted()
const listeners = new Set()

function readMuted() {
  try { return window.localStorage.getItem(STORAGE_KEY) === 'off' } catch { return false }
}

export const isGuideSoundMuted = () => muted

export function setGuideSoundMuted(value) {
  muted = Boolean(value)
  try { window.localStorage.setItem(STORAGE_KEY, muted ? 'off' : 'on') } catch { /* stockage indisponible */ }
  if (muted) stopGuideVoice()
  listeners.forEach((listener) => listener(muted))
}

export function onGuideSoundChange(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Contexte audio créé à la demande ; les navigateurs ne l'autorisent qu'après un geste de l'utilisateur.
function audio() {
  if (muted || typeof window === 'undefined') return null
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return null
  if (!ctx) {
    ctx = new AudioCtx()
    master = ctx.createGain()
    master.gain.value = MASTER_VOLUME
    // Compresseur léger : aucun son ne dépasse, même superposé.
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -18
    limiter.ratio.value = 6
    master.connect(limiter).connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx.state === 'running' ? ctx : null
}

// Débloque l'audio au premier geste (clic, touche, toucher).
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (!muted) audio()
    if (ctx?.state === 'running') ['pointerdown', 'keydown', 'touchstart'].forEach((type) => window.removeEventListener(type, unlock, true))
  }
  ;['pointerdown', 'keydown', 'touchstart'].forEach((type) => window.addEventListener(type, unlock, true))
}

function noise(ac) {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
  }
  const source = ac.createBufferSource()
  source.buffer = noiseBuffer
  return source
}

// Note douce : attaque progressive puis extinction exponentielle (aucun clic audible).
function tone(ac, { freq, to, type = 'sine', at = 0, attack = 0.012, length = 0.25, volume = 0.1 }) {
  const start = ac.currentTime + at
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, start)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + length * 0.8)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  osc.connect(gain).connect(master)
  osc.start(start)
  osc.stop(start + length + 0.05)
}

// Souffle filtré (fil qui se tend, apparition).
function breath(ac, { at = 0, length = 0.5, from = 500, to = 2200, volume = 0.05, q = 1.2 }) {
  const start = ac.currentTime + at
  const source = noise(ac)
  const filter = ac.createBiquadFilter()
  const gain = ac.createGain()
  filter.type = 'bandpass'
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, start)
  filter.frequency.exponentialRampToValueAtTime(to, start + length)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + length * 0.45)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  source.connect(filter).connect(gain).connect(master)
  source.start(start, Math.random() * 0.4)
  source.stop(start + length + 0.05)
}

// ─── Voix de Léon : syllabes inventées, façon personnages de jeux vidéo ─────────────────
// Une voix d'homme (fondamentale ~120 Hz) passe par trois filtres « formants » qui
// sculptent une voyelle (a, é, i, o, ou). Une petite consonne soufflée précède parfois la voyelle.
const VOWELS = {
  a: [[730, 1], [1090, 0.5], [2440, 0.18]],
  e: [[530, 1], [1840, 0.45], [2480, 0.18]],
  i: [[300, 1], [2200, 0.35], [2950, 0.15]],
  o: [[570, 1], [840, 0.6], [2410, 0.12]],
  u: [[320, 1], [870, 0.45], [2240, 0.1]]
}
const VOWEL_KEYS = Object.keys(VOWELS)
const VOICE_PITCH = 118

function syllable(ac, { at = 0, vowel, pitch = VOICE_PITCH, bend = 0.9, length = 0.13, volume = 0.16, consonant = Math.random() < 0.55 }) {
  const start = ac.currentTime + at
  const formants = VOWELS[vowel] || VOWELS.a

  // Source : onde en dents de scie avec un léger vibrato (timbre de voix).
  const source = ac.createOscillator()
  source.type = 'sawtooth'
  source.frequency.setValueAtTime(pitch, start)
  source.frequency.exponentialRampToValueAtTime(pitch * bend, start + length)
  const vibrato = ac.createOscillator()
  const vibratoDepth = ac.createGain()
  vibrato.frequency.value = 6 + Math.random() * 2
  vibratoDepth.gain.value = pitch * 0.025
  vibrato.connect(vibratoDepth).connect(source.frequency)

  // Enveloppe : la syllabe s'ouvre vite et se referme en douceur.
  const env = ac.createGain()
  env.gain.setValueAtTime(0.0001, start)
  env.gain.exponentialRampToValueAtTime(volume, start + 0.022)
  env.gain.setValueAtTime(volume, start + length * 0.6)
  env.gain.exponentialRampToValueAtTime(0.0001, start + length)

  const soften = ac.createBiquadFilter()
  soften.type = 'lowpass'
  soften.frequency.value = 3200
  env.connect(soften).connect(master)

  formants.forEach(([freq, gainValue]) => {
    const filter = ac.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = freq
    filter.Q.value = freq / 90
    const gain = ac.createGain()
    gain.gain.value = gainValue * 2.2
    source.connect(filter).connect(gain).connect(env)
  })

  source.start(start); vibrato.start(start)
  source.stop(start + length + 0.05); vibrato.stop(start + length + 0.05)

  // Consonne : petit souffle bref avant la voyelle (« ch », « s », « p »…).
  if (consonant) {
    const burst = noise(ac)
    const filter = ac.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 1800 + Math.random() * 2600
    filter.Q.value = 1.4
    const gain = ac.createGain()
    const burstAt = Math.max(ac.currentTime, start - 0.005)
    gain.gain.setValueAtTime(0.0001, burstAt)
    gain.gain.exponentialRampToValueAtTime(volume * 0.22, burstAt + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.035)
    burst.connect(filter).connect(gain).connect(master)
    burst.start(burstAt, Math.random() * 0.5)
    burst.stop(start + 0.05)
  }
}

const randomVowel = () => VOWEL_KEYS[Math.floor(Math.random() * VOWEL_KEYS.length)]

export const guideSounds = {
  appear() {
    const ac = audio(); if (!ac) return
    // Petit « pop » d'apparition, puis Léon salue : « Hé-ho ! » (voix qui monte puis retombe).
    breath(ac, { length: 0.3, from: 300, to: 1600, volume: 0.03 })
    tone(ac, { freq: 220, to: 440, at: 0.02, length: 0.14, volume: 0.05 })
    syllable(ac, { at: 0.12, vowel: 'e', pitch: VOICE_PITCH * 1.15, bend: 1.35, length: 0.17, volume: 0.17, consonant: true })
    syllable(ac, { at: 0.31, vowel: 'o', pitch: VOICE_PITCH * 1.5, bend: 0.72, length: 0.26, volume: 0.17, consonant: false })
  },
  // Une syllabe de « charabia » : appelée régulièrement pendant que Léon parle.
  // phrase : 0 → 1, position dans la phrase (la voix descend doucement vers la fin).
  speak(phrase = 0) {
    const ac = audio(); if (!ac) return
    const pitch = VOICE_PITCH * (1.18 - phrase * 0.2) * (0.92 + Math.random() * 0.2)
    syllable(ac, {
      vowel: randomVowel(),
      pitch,
      bend: Math.random() < 0.3 ? 1.12 : 0.9,
      length: 0.09 + Math.random() * 0.06,
      volume: 0.3 + Math.random() * 0.06
    })
  },
  thread() {
    const ac = audio(); if (!ac) return
    breath(ac, { length: 0.6, from: 450, to: 2400, volume: 0.04, q: 1.6 })
  },
  land() {
    const ac = audio(); if (!ac) return
    tone(ac, { freq: 180, to: 90, type: 'sine', length: 0.12, volume: 0.09, attack: 0.004 })
    tone(ac, { freq: 1046.5, type: 'triangle', at: 0.01, length: 0.09, volume: 0.025, attack: 0.003 })
  },
  success() {
    const ac = audio(); if (!ac) return
    ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      tone(ac, { freq, at: i * 0.085, length: 0.6, volume: 0.06 })
      tone(ac, { freq: freq * 2, at: i * 0.085, length: 0.3, volume: 0.008 })
    })
  },
  close() {
    const ac = audio(); if (!ac) return
    tone(ac, { freq: 659.25, length: 0.2, volume: 0.05 })
    tone(ac, { freq: 493.88, at: 0.09, length: 0.3, volume: 0.05 })
  },
  // Petit son de confirmation quand on réactive le son.
  toggleOn() {
    const ac = audio(); if (!ac) return
    tone(ac, { freq: 659.25, length: 0.18, volume: 0.05 })
    tone(ac, { freq: 987.77, at: 0.07, length: 0.25, volume: 0.045 })
  }
}

// ─── Voix enregistrée de Léon (Gemini TTS, fichiers de public/guide/voix) ──────────────
// Générée une fois par « npm run voice:guide » ; une étape sans fichier garde la voix inventée.
const VOICE_DIR = '/guide/voix/'
let manifestPromise = null
const voices = new Map() // clé d'étape → { element, analyser }
let currentVoice = null

export function loadGuideVoices() {
  if (!manifestPromise) {
    manifestPromise = fetch(`${VOICE_DIR}manifest.json`)
      .then((response) => (response.ok ? response.json() : {}))
      .catch(() => ({}))
  }
  return manifestPromise
}

function voiceElement(key, entry) {
  let voice = voices.get(key)
  if (!voice) {
    const element = new Audio(`${VOICE_DIR}${entry.file}`)
    element.preload = 'auto'
    voice = { element, analyser: null }
    voices.set(key, voice)
  }
  return voice
}

/** Charge à l'avance la voix d'une étape (la suivante, par exemple). */
export async function preloadGuideVoice(key) {
  const entry = (await loadGuideVoices())[key]
  if (entry) voiceElement(key, entry)
}

/** Arrête la voix en cours (ou seulement celle de cette étape). */
export function stopGuideVoice(key) {
  if (!currentVoice || (key && currentVoice.key !== key)) return
  currentVoice.voice.element.pause()
  currentVoice = null
}

/**
 * Joue la voix d'une étape. Renvoie { duration, element, level } ou null (pas de fichier,
 * son coupé, ou lecture refusée par le navigateur avant tout clic).
 * level() : volume instantané de la voix (0 → 1), pour faire bouger la bouche de l'avatar.
 */
export async function playGuideVoice(key) {
  stopGuideVoice()
  if (muted) return null
  const entry = (await loadGuideVoices())[key]
  if (!entry || muted) return null
  const voice = voiceElement(key, entry)
  const { element } = voice
  const token = { key, voice }
  currentVoice = token

  // Analyse du volume : la voix passe par le contexte audio (une seule fois par élément).
  const ac = audio()
  if (ac && !voice.analyser) {
    try {
      const source = ac.createMediaElementSource(element)
      const analyser = ac.createAnalyser()
      analyser.fftSize = 512
      source.connect(analyser)
      analyser.connect(ac.destination)
      voice.analyser = analyser
    } catch { /* lecture simple, sans analyse */ }
  }

  element.currentTime = 0
  element.volume = 1
  try {
    await element.play()
  } catch {
    if (currentVoice === token) currentVoice = null
    return null
  }
  if (currentVoice !== token) { element.pause(); return null }

  const data = voice.analyser ? new Uint8Array(voice.analyser.fftSize) : null
  const level = () => {
    if (!data) return null
    voice.analyser.getByteTimeDomainData(data)
    let sum = 0
    for (const value of data) sum += ((value - 128) / 128) ** 2
    return Math.sqrt(sum / data.length)
  }
  return { duration: entry.duration || element.duration || 0, element, level }
}
