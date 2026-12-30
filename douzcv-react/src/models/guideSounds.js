/**
 * Effets sonores doux du guide, synthétisés avec WebAudio (aucun fichier à charger).
 *  - appear  : Léon apparaît à l’ouverture du guide (petit « pop » et deux notes qui montent)
 *  - thread  : le fil se tend vers la note suivante (souffle léger et glissé doux)
 *  - land    : la nouvelle note se pose (carillon clair, une note de plus à chaque étape)
 *  - success : guide terminé (petit carillon)
 *  - close   : guide fermé avant la fin (deux notes qui descendent)
 *  - check, uncheck : case cochée ou décochée (voir TickCard)
 *  - press : bouton en relief qui s’enfonce (voir main.jsx)
 *  - micOn, micOff : le micro s’allume (deux notes qui montent) ou se coupe (deux notes qui descendent), voir useDictation
 * Le son peut être coupé depuis le guide ; le choix est mémorisé dans le navigateur.
 */

const STORAGE_KEY = 'douzcv:guide:son'
const MASTER_VOLUME = 0.55

let ctx = null
let master = null
let noiseBuffer = null
let muted = readMuted()
const listeners = new Set()

const SCALE = [783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98] // sol, la, do, ré, mi, sol
let touches = 0
let lastTouch = -Infinity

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
  // « interrupted » : iPhone, au retour d'un appel ou d'une autre application.
  if (ctx.state !== 'running') ctx.resume().catch(() => {})
  return ctx.state === 'running' ? ctx : null
}

// Sur téléphone, le tout premier toucher débloque l'audio avec un léger retard : le son l'attend.
function whenAudible(play) {
  const ac = audio()
  if (ac) play(ac)
  else if (!muted && ctx) ctx.resume().then(() => play(ctx), () => {})
}

// Sans cette attente, la sortie audio mange le début du son, surtout du tout premier (mesuré : 14 dB de moins).
const soon = (ac) => (ac.currentTime < 0.3 ? 0.12 : 0.02 + (ac.baseLatency || 0))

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

// Cloche douce : fondamentale + harmoniques de cloche qui s'éteignent plus vite.
function bell(ac, { freq, at = 0, volume = 0.1, length = 1.5 }) {
  tone(ac, { freq, at, attack: 0.008, length, volume })
  tone(ac, { freq: freq * 2.76, at, attack: 0.004, length: length * 0.35, volume: volume * 0.18 })
  tone(ac, { freq: freq * 5.4, at, attack: 0.003, length: length * 0.15, volume: volume * 0.06 })
}

// Notes des transitions : la mélodie monte doucement d'une étape à l'autre puis recommence.
const CHIMES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]
let chimeIndex = -1
function nextChime(advance) {
  const next = (chimeIndex + 1) % CHIMES.length
  if (advance) chimeIndex = next
  const freq = CHIMES[advance ? chimeIndex : next]
  return [freq * 0.75, freq]
}

export const guideSounds = {
  appear() {
    const ac = audio(); if (!ac) return
    // Léon apparaît : petit « pop » et deux notes qui montent.
    breath(ac, { length: 0.35, from: 300, to: 1600, volume: 0.035 })
    tone(ac, { freq: 220, to: 440, at: 0.02, length: 0.16, volume: 0.07 })
    tone(ac, { freq: 523.25, at: 0.12, length: 0.42, volume: 0.07 })
    tone(ac, { freq: 783.99, at: 0.22, length: 0.55, volume: 0.06 })
    tone(ac, { freq: 1567.98, at: 0.22, length: 0.4, volume: 0.012 })
  },
  thread() {
    const ac = audio(); if (!ac) return
    // Le fil se tend : souffle très léger et glissement doux vers la note suivante.
    breath(ac, { length: 0.45, from: 600, to: 1800, volume: 0.022, q: 2 })
    const [low, high] = nextChime(false)
    tone(ac, { freq: low, to: high, at: 0.05, attack: 0.06, length: 0.4, volume: 0.035 })
  },
  land() {
    const ac = audio(); if (!ac) return
    // La note se pose : carillon clair et apaisant, une note différente à chaque étape (gamme pentatonique).
    const [, freq] = nextChime(true)
    bell(ac, { freq, volume: 0.13 })
    bell(ac, { freq: freq * 1.5, at: 0.11, volume: 0.06, length: 1.1 })
    tone(ac, { freq: 140, to: 95, length: 0.1, volume: 0.05, attack: 0.004 })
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
  // Case cochée : deux notes claires qui montent. Avec `stamp`, le choc sourd d'un tampon d'abord.
  check(stamp = false) {
    whenAudible((ac) => {
      if (stamp) {
        breath(ac, { length: 0.09, from: 900, to: 180, volume: 0.16, q: 0.7 })
        tone(ac, { freq: 150, to: 62, length: 0.16, volume: 0.34, attack: 0.003 })
      }
      const at = stamp ? 0.13 : 0
      tone(ac, { freq: 783.99, at, attack: 0.005, length: 0.16, volume: 0.09 })
      bell(ac, { freq: 1174.66, at: at + 0.075, volume: 0.1, length: 0.7 })
    })
  },
  // Case décochée : une note basse, discrète.
  uncheck() {
    whenAudible((ac) => tone(ac, { freq: 392, to: 294, length: 0.16, volume: 0.06, attack: 0.005 }))
  },
  // Bouton en relief : une goutte de son, ronde et très douce. Des touches qui se suivent montent la gamme, un peu plus
  // présentes à chaque fois ; après une pause, on repart du bas. Jamais sous 700 Hz : un haut-parleur de téléphone ne le rend pas.
  press() {
    const now = performance.now()
    touches = now - lastTouch < 1600 ? Math.min(touches + 1, SCALE.length - 1) : 0
    lastTouch = now
    const freq = SCALE[touches]
    const volume = 0.15 + touches * 0.012
    whenAudible((ac) => {
      const at = soon(ac)
      tone(ac, { freq: freq * 0.94, to: freq, at, length: 0.3, volume, attack: 0.014 })
      tone(ac, { freq: freq * 2, at: at + 0.02, length: 0.2, volume: volume * 0.16, attack: 0.02 })
    })
  },
  micOn() {
    whenAudible((ac) => {
      const at = soon(ac)
      tone(ac, { freq: 783.99, at, length: 0.16, volume: 0.24, attack: 0.005 })
      bell(ac, { freq: 1318.51, at: at + 0.1, length: 0.45, volume: 0.28 })
    })
  },
  micOff() {
    whenAudible((ac) => {
      const at = soon(ac)
      tone(ac, { freq: 1174.66, at, length: 0.13, volume: 0.24, attack: 0.005 })
      tone(ac, { freq: 783.99, to: 710, at: at + 0.11, length: 0.26, volume: 0.28, attack: 0.005 })
    })
  },
  // Petit son de confirmation quand on réactive le son.
  toggleOn() {
    const ac = audio(); if (!ac) return
    tone(ac, { freq: 659.25, length: 0.18, volume: 0.05 })
    tone(ac, { freq: 987.77, at: 0.07, length: 0.25, volume: 0.045 })
  }
}

// ─── Voix enregistrée de Léon (fichiers MP3 de public/guide/voix, listés dans manifest.json) ──────────────
// Seule la première note du guide a une voix (enregistrement ElevenLabs) ; les autres étapes sont sans voix.
const VOICE_DIR = '/guide/voix/'
let manifestPromise = null
const voices = new Map() // clé d'étape → { element, analyser }
let currentVoice = null

let manifest = null // liste des voix, une fois chargée

export function loadGuideVoices() {
  if (!manifestPromise) {
    manifestPromise = fetch(`${VOICE_DIR}manifest.json`)
      .then((response) => (response.ok ? response.json() : {}))
      .catch(() => ({}))
      .then((data) => { manifest = data; return data })
  }
  return manifestPromise
}

/** L'étape a-t-elle une voix ? null tant que la liste n'est pas chargée. */
export function hasGuideVoice(key) {
  return manifest ? Boolean(manifest[key]) && !muted : null
}

function voiceElement(key, entry, src = `${VOICE_DIR}${entry.file}`) {
  let voice = voices.get(key)
  if (!voice) {
    const element = new Audio(src)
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

/**
 * Prépare le guide pendant que l'application charge : liste des voix, voix des notes (téléchargées
 * une fois, gardées en mémoire, lecteur prêt) et images de l'avatar, déjà décodées.
 * Renvoie une promesse tenue quand tout ce qui est demandé est prêt : le guide peut alors
 * s'ouvrir et Léon parler au même instant.
 */
const VOICE_GRACE_MS = 250
const PLAY_START_MAX_MS = 1500
const wait = (ms) => new Promise((resolve) => { window.setTimeout(resolve, ms) })
const imageReady = new Map() // image → promesse « décodée »
const voiceReady = new Map() // clé de voix → promesse « prête à jouer »

function waitPlayable(element) {
  if (element.readyState >= 3) return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => { element.removeEventListener('canplaythrough', done); element.removeEventListener('error', done); resolve() }
    element.addEventListener('canplaythrough', done)
    element.addEventListener('error', done)
    element.load()
    // Certains navigateurs (iPhone) ne préparent pas le son avant un geste : on n'attend pas plus.
    window.setTimeout(done, 1200)
  })
}

export function warmUpGuide({ voiceKeys = [], images = [] } = {}) {
  if (typeof window === 'undefined') return Promise.resolve()
  const imagePromises = images.filter(Boolean).map((src) => {
    if (!imageReady.has(src)) {
      const image = new Image()
      image.decoding = 'async'
      image.src = src
      imageReady.set(src, (image.decode ? image.decode() : Promise.resolve()).catch(() => {}))
    }
    return imageReady.get(src)
  })
  const voicesPromise = loadGuideVoices().then((list) => Promise.all(voiceKeys.map((key) => {
    const entry = list[key]
    if (!entry) return null
    if (!voiceReady.has(key)) {
      // Fichier téléchargé une fois et gardé en mémoire (iOS ignore preload="auto") : le lecteur
      // le lit ensuite sans repasser par le réseau.
      voiceReady.set(key, fetch(`${VOICE_DIR}${entry.file}`)
        .then((response) => (response.ok ? response.blob() : null))
        .catch(() => null)
        .then((blob) => (blob ? waitPlayable(voiceElement(key, entry, URL.createObjectURL(blob)).element) : null)))
    }
    return voiceReady.get(key)
  })))
  return Promise.all([voicesPromise, ...imagePromises]).then(() => {})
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
  // Voix en cours de préchargement : on l'attend un très court instant. Si elle n'est pas là (connexion
  // lente), Léon écrit sans voix plutôt que de laisser la note vide.
  if (voiceReady.has(key)) {
    const ready = await Promise.race([voiceReady.get(key).then(() => true), wait(VOICE_GRACE_MS).then(() => false)])
    if (!ready) return null
  }
  if (muted) return null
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
    // Lecture qui ne démarre pas (son encore en chargement) : on n'attend pas plus.
    const started = await Promise.race([element.play().then(() => true), wait(PLAY_START_MAX_MS).then(() => false)])
    if (!started) throw new Error('lecture trop lente')
  } catch {
    element.pause()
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
