/*
 * « Licencié par SMS » — jeu de bagarre comique en 2D (HTML, CSS, JS, sans dépendance).
 *
 * Déroulé : logo animé → nom du héros → histoire en dialogues → la rue (4 vagues d'employés envoyés
 * par le RH, chacune présentée par un dialogue) → le hall (combat contre Monsieur RH) → fin.
 * Les images sont dans assets/ (voir PROMPTS.md).
 */
(() => {
  'use strict'

  // ─── Réglages ────────────────────────────────────────────────────────────
  const W = 960
  const H = 540
  // Dans le site : retour aux modèles ; joué à part (serveur du jeu) : le site en ligne.
  const DOUZCV_URL = location.port === '5180' ? 'https://generateur-cv-delta-coral.vercel.app/' : '/modeles'

  const HERO = { speed: 250, maxHp: 6, pens: 36, invulnerable: 1.1 }
  const JUMP_SPEED = 640 // vitesse verticale au départ du saut
  const GRAVITY = 1900
  const AIRBORNE = 46 // au-dessus de cette hauteur, Léon passe au-dessus des attaques
  const RUN_AFTER = 0.55 // secondes de marche continue avant de courir
  // Bande de sol où marchent les personnages, selon le décor.
  const GROUNDS = { street: [440, 528], lobby: [412, 530] }
  // Hauteur à l'écran (au premier plan) de chaque personnage, mesurée sur sa pose de référence.
  const SIZES = { hero: ['hero-idle', 176], intern: ['intern-walk-1', 160], accountant: ['accountant-walk-1', 164], guard: ['guard-walk-1', 194], rh: ['rh-idle', 236] }

  const ENEMY_TYPES = {
    intern: { hp: 2, speed: 125, score: 100, ranged: true, damage: 1 },
    accountant: { hp: 3, speed: 108, score: 150, ranged: false, damage: 1 },
    guard: { hp: 6, speed: 150, score: 300, ranged: false, damage: 2, charge: true }
  }
  const WAVES = [
    { x: 430, label: 'Vague 1', dialog: 'wave1', foes: ['intern', 'intern', 'intern'] },
    { x: 1160, label: 'Vague 2', dialog: 'wave2', foes: ['intern', 'accountant', 'intern', 'accountant'] },
    { x: 1900, label: 'Vague 3', dialog: 'wave3', foes: ['accountant', 'accountant', 'guard', 'intern'] },
    { x: 2620, label: 'Vague 4', dialog: 'wave4', foes: ['guard', 'intern', 'accountant', 'guard', 'intern'] }
  ]

  // ─── Images ──────────────────────────────────────────────────────────────
  const PNG = [
    'hero-idle', 'hero-walk-1', 'hero-walk-2', 'hero-run', 'hero-throw-notebook', 'hero-throw-pens', 'hero-hurt', 'hero-angry',
    'hero-phone', 'hero-jump', 'hero-victory', 'hero-tired',
    'intern-walk-1', 'intern-walk-2', 'intern-attack', 'intern-dizzy', 'accountant-walk-1', 'accountant-walk-2', 'accountant-attack',
    'accountant-dizzy', 'guard-walk-1', 'guard-walk-2', 'guard-attack', 'guard-dizzy',
    'rh-idle', 'rh-sms', 'rh-throw-letters', 'rh-throw-stamp', 'rh-hurt', 'rh-angry', 'rh-defeated', 'rh-surrender',
    'notebook', 'notebook-red', 'pen', 'pen-red', 'coffee-cup', 'letter', 'stamp', 'coffee', 'notebooks-pack', 'pen-case', 'star', 'heart'
  ]
  const JPG = ['bg-home', 'bg-street', 'bg-lobby', 'scene-morning', 'scene-sms', 'scene-angry', 'scene-ending', 'portrait-grace', 'portrait-maelle', 'portrait-junior']
  const images = {}
  const anchors = {} // position horizontale des pieds (0 à 1) de chaque pose, pour que le corps ne saute pas
  const loading = [...PNG.map((n) => [n, 'png']), ...JPG.map((n) => [n, 'jpg'])].map(([name, ext]) => new Promise((resolve) => {
    const img = new Image()
    img.onload = () => { if (ext === 'png') anchors[name] = feetAnchor(img); resolve() }
    img.onerror = resolve
    img.src = `assets/${name}.${ext}`
    images[name] = img
  }))
  const ready = (name) => images[name]?.complete && images[name].naturalWidth > 0
  const src = (name) => images[name]?.src || ''

  // Centre des pieds : moyenne des pixels visibles du bas de l'image.
  function feetAnchor(img) {
    try {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth; c.height = img.naturalHeight
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0)
      const rows = Math.max(4, Math.round(c.height * 0.1))
      const data = g.getImageData(0, c.height - rows, c.width, rows).data
      let sum = 0; let count = 0
      for (let i = 3; i < data.length; i += 4) if (data[i] > 120) { sum += ((i - 3) / 4) % c.width; count += 1 }
      return count ? sum / count / c.width : 0.5
    } catch { return 0.5 }
  }

  // ─── Éléments de la page ─────────────────────────────────────────────────
  const $ = (id) => document.getElementById(id)
  const canvas = $('game')
  const ctx = canvas.getContext('2d')
  const ui = {
    logo: $('screen-logo'), vn: $('vn'), hud: $('hud'), pause: $('screen-pause'), over: $('screen-over'), end: $('screen-end'),
    hearts: $('hud-hearts'), pens: $('hud-pens'), stage: $('hud-stage'), score: $('hud-score'), heroName: $('hud-name'),
    bossBar: $('boss-bar'), bossLife: $('boss-life'), pad: $('pad')
  }

  // ─── Sons (générés, aucun fichier) ───────────────────────────────────────
  let audio = null
  let muted = false
  function sound(type) {
    if (muted) return
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)()
      const t = audio.currentTime
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      const presets = {
        throw: [520, 260, 0.08, 'triangle', 0.12], pens: [880, 440, 0.07, 'square', 0.05], hit: [180, 70, 0.12, 'sawtooth', 0.12],
        hurt: [140, 60, 0.25, 'square', 0.13], pickup: [600, 1200, 0.15, 'sine', 0.12], ko: [400, 90, 0.35, 'triangle', 0.13],
        boss: [90, 60, 0.5, 'sawtooth', 0.12], win: [520, 1040, 0.5, 'triangle', 0.14], type: [660, 640, 0.025, 'square', 0.025],
        stamp: [120, 40, 0.3, 'sawtooth', 0.2], buzz: [95, 90, 0.18, 'sawtooth', 0.07], jump: [300, 720, 0.16, 'square', 0.07], land: [140, 70, 0.08, 'triangle', 0.1]
      }
      const [from, to, duration, wave, volume] = presets[type] || presets.hit
      osc.type = wave
      osc.frequency.setValueAtTime(from, t)
      osc.frequency.exponentialRampToValueAtTime(to, t + duration)
      gain.gain.setValueAtTime(volume, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration)
      osc.connect(gain).connect(audio.destination)
      osc.start(t)
      osc.stop(t + duration)
    } catch { /* son indisponible */ }
  }

  // ─── Musique (générée en direct, aucun fichier) ──────────────────────────
  // Séquenceur en doubles-croches : nappes d'accords, basse, mélodie et batterie, programmés
  // légèrement en avance sur l'horloge audio pour un rythme régulier. Chaque changement de
  // morceau se fait en fondu enchaîné ; l'histoire change de musique selon l'émotion de la scène.
  const bar16 = (notes) => Array.from({ length: 16 }, (_, i) => notes[i] ?? null)
  const TRACKS = {
    // Écran titre : paisible et aérien (do majeur 7).
    title: {
      // Accords une octave plus haut et ondes plus riches : bien audibles sur un haut-parleur de téléphone.
      bpm: 66, pad: [[60, 67, 71, 76], [57, 64, 67, 72], [53, 60, 64, 69], [55, 62, 67, 69]], padWave: 'triangle', padVol: 0.075,
      lead: 'triangle', leadVol: 0.12, leadLen: 7,
      melody: [bar16({ 0: 76, 6: 74, 10: 71 }), bar16({ 0: 72, 8: 69, 12: 72 }), bar16({ 0: 69, 6: 72, 10: 76 }), bar16({ 0: 74, 8: 71 })]
    },
    // Petit-déjeuner en famille : chaleureux (fa majeur), arpèges doux.
    family: {
      bpm: 88, pad: [[41, 53, 57, 60], [38, 50, 53, 57], [34, 50, 53, 58], [36, 48, 52, 55]], padWave: 'triangle', padVol: 0.05,
      lead: 'triangle', leadVol: 0.075, leadLen: 2.5, drums: 'light',
      melody: [
        bar16({ 0: 65, 2: 69, 4: 72, 6: 77, 8: 76, 10: 72, 12: 69, 14: 72 }),
        bar16({ 0: 62, 2: 65, 4: 69, 6: 74, 8: 72, 10: 69, 12: 65, 14: 69 }),
        bar16({ 0: 58, 2: 62, 4: 65, 6: 70, 8: 69, 10: 65, 12: 62, 14: 65 }),
        bar16({ 0: 60, 2: 64, 4: 67, 6: 72, 8: 76, 12: 79 })
      ]
    },
    // Le SMS arrive : suspense, nappe dissonante et battements de cœur.
    tension: {
      bpm: 60, pad: [[38, 45, 51], [38, 44, 51], [38, 45, 52], [37, 44, 50]], padWave: 'triangle', padVol: 0.06,
      lead: 'triangle', leadVol: 0.05, leadLen: 10, drums: 'heart',
      melody: [bar16({ 0: 86 }), bar16({ 8: 85 }), bar16({ 0: 86, 12: 87 }), bar16({ 4: 85 })]
    },
    // Licencié : triste et lent (la mineur).
    sad: {
      bpm: 64, pad: [[45, 52, 57, 60], [41, 53, 57, 60], [36, 52, 55, 60], [40, 52, 56, 59]], padWave: 'triangle', padVol: 0.06,
      lead: 'triangle', leadVol: 0.07, leadLen: 6,
      melody: [bar16({ 0: 76, 6: 74, 8: 72, 12: 71 }), bar16({ 0: 72, 6: 69, 12: 65 }), bar16({ 0: 67, 4: 69, 8: 72, 12: 71 }), bar16({ 0: 68, 8: 71, 12: 69 })]
    },
    // Léon se relève : déterminé, basse qui pousse (ré mineur).
    determined: {
      bpm: 108, pad: [[38, 50, 53, 57], [34, 50, 53, 58], [36, 48, 52, 55], [33, 49, 52, 57]], padWave: 'triangle', padVol: 0.03,
      bass: 'sawtooth', bassVol: 0.05, bassLine: [26, null, 26, 38, null, 26, null, 26, 26, null, 26, 38, null, 26, 38, null],
      lead: 'square', leadVol: 0.025, leadLen: 1.6, drums: 'light',
      melody: [bar16({ 0: 74, 3: 72, 6: 69, 8: 74, 12: 77 }), bar16({ 0: 77, 3: 74, 6: 70, 10: 74 }), bar16({ 0: 72, 3: 76, 6: 79, 8: 76, 12: 72 }), bar16({ 0: 73, 4: 76, 8: 81, 12: 79 })]
    },
    // Monsieur RH dans son hall : sournois, basse chromatique.
    villain: {
      bpm: 84, pad: [[33, 45, 48, 52], [34, 46, 49, 53], [33, 45, 48, 52], [32, 44, 47, 51]], padWave: 'triangle', padVol: 0.03,
      bass: 'triangle', bassVol: 0.07, bassLine: [33, null, null, 36, null, null, 35, null, 34, null, null, 33, null, 32, null, null],
      lead: 'sawtooth', leadVol: 0.018, leadLen: 2, drums: 'soft',
      melody: [bar16({ 0: 69, 3: 72, 6: 71, 10: 68 }), bar16({ 2: 70, 6: 73, 8: 72 }), bar16({ 0: 69, 3: 72, 6: 75, 8: 74, 12: 72 }), bar16({ 0: 71, 4: 68, 8: 64 })]
    },
    // Rue : funky et entraînant (do mineur pentatonique).
    street: {
      bpm: 124, lead: 'square', leadVol: 0.035, leadLen: 1.4, bass: 'sawtooth', bassVol: 0.07, drums: 'full',
      bassLine: [36, null, 36, 48, null, 36, 39, null, 41, null, 41, 53, null, 43, 39, null],
      melody: [
        [72, null, 75, null, 77, 75, null, 72, null, 70, 72, null, 67, null, null, null],
        [72, null, 75, null, 77, 79, null, 82, null, 79, 77, null, 75, 77, 75, null],
        [79, null, 77, null, 75, 77, null, 75, 72, null, 70, null, 72, null, null, null],
        [67, 70, 72, null, 75, null, 72, 70, null, 67, null, 70, 72, null, null, null]
      ]
    },
    // Monsieur RH : plus rapide et plus tendu (la mineur).
    boss: {
      bpm: 146, lead: 'square', leadVol: 0.035, leadLen: 1.4, bass: 'sawtooth', bassVol: 0.07, drums: 'full',
      bassLine: [33, 33, null, 33, 36, null, 33, 45, 31, 31, null, 31, 34, null, 31, 43],
      melody: [
        [69, null, 72, null, 71, 69, null, 67, null, 69, null, null, 64, null, null, null],
        [69, null, 72, null, 76, 74, null, 72, 71, null, 72, null, 74, null, 76, null],
        [81, null, 79, null, 77, 76, null, 74, null, 72, null, 71, 69, null, null, null],
        [64, 65, 67, null, 69, null, 71, 72, null, 74, 76, null, 77, 76, 74, 71]
      ]
    },
    // Fin heureuse : lumineux (do majeur).
    joy: {
      bpm: 104, pad: [[48, 52, 55, 60], [45, 52, 57, 60], [41, 53, 57, 60], [43, 50, 55, 59]], padWave: 'triangle', padVol: 0.045,
      bass: 'triangle', bassVol: 0.06, bassLine: [36, null, null, 43, null, null, 36, null, 36, null, null, 43, null, 40, null, null],
      lead: 'triangle', leadVol: 0.05, leadLen: 2, drums: 'light',
      melody: [bar16({ 0: 72, 2: 76, 4: 79, 6: 84, 8: 83, 10: 79, 12: 76, 14: 79 }), bar16({ 0: 72, 2: 76, 4: 81, 8: 79, 12: 76 }), bar16({ 0: 77, 2: 81, 4: 84, 6: 81, 8: 77, 12: 72 }), bar16({ 0: 74, 2: 79, 4: 83, 8: 86, 12: 84 })]
    }
  }
  // Volume de chaque morceau, mesuré pour être au même niveau sonore que la musique d'action (rue, boss).
  const TRACK_GAIN = { title: 1.5, family: 2.15, tension: 2.9, sad: 2.35, determined: 2.9, villain: 3.7, joy: 2.3, street: 1, boss: 1 }
  const music = { track: null, step: 0, bar: 0, nextTime: 0, timer: 0, out: null, bus: null, noise: null }
  const midi = (note) => 440 * 2 ** ((note - 69) / 12)

  function musicOutput() {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)()
    if (!music.out) {
      music.out = audio.createGain()
      music.out.gain.value = muted ? 0 : 0.5
      // Limiteur : aucun morceau ne sature, même relevé.
      const limiter = audio.createDynamicsCompressor()
      limiter.threshold.value = -8
      limiter.ratio.value = 8
      limiter.attack.value = 0.003
      limiter.release.value = 0.2
      music.out.connect(limiter).connect(audio.destination)
      const buffer = audio.createBuffer(1, audio.sampleRate * 0.3, audio.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
      music.noise = buffer
    }
    return music.out
  }

  // Chaque morceau joue dans son propre bus : l'ancien s'éteint pendant que le nouveau monte.
  function fadeOutBus(seconds = 1.2) {
    const old = music.bus
    if (!old) return
    const t = audio.currentTime
    old.gain.cancelScheduledValues(t)
    old.gain.setValueAtTime(old.gain.value, t)
    old.gain.linearRampToValueAtTime(0, t + seconds)
    window.setTimeout(() => old.disconnect(), seconds * 1000 + 200)
    music.bus = null
  }
  function newBus(fadeIn, level = 1) {
    const bus = audio.createGain()
    const t = audio.currentTime
    bus.gain.setValueAtTime(fadeIn ? 0.0001 : level, t)
    if (fadeIn) bus.gain.linearRampToValueAtTime(level, t + fadeIn)
    bus.connect(music.out)
    music.bus = bus
    return bus
  }

  function tone(note, time, duration, type, volume, attack = 0.01) {
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(midi(note), time)
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(volume, time + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(duration, attack + 0.05))
    osc.connect(gain).connect(music.bus)
    osc.start(time)
    osc.stop(time + Math.max(duration, attack + 0.05) + 0.02)
  }

  function drum(kind, time, level = 1) {
    if (kind === 'kick') {
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.frequency.setValueAtTime(150, time)
      osc.frequency.exponentialRampToValueAtTime(40, time + 0.12)
      gain.gain.setValueAtTime(0.5 * level, time)
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16)
      osc.connect(gain).connect(music.bus)
      osc.start(time); osc.stop(time + 0.18)
      return
    }
    const src = audio.createBufferSource()
    src.buffer = music.noise
    const filter = audio.createBiquadFilter()
    filter.type = kind === 'hat' ? 'highpass' : 'bandpass'
    filter.frequency.value = kind === 'hat' ? 7000 : 1800
    const gain = audio.createGain()
    const length = kind === 'hat' ? 0.04 : 0.14
    gain.gain.setValueAtTime((kind === 'hat' ? 0.08 : 0.22) * level, time)
    gain.gain.exponentialRampToValueAtTime(0.001, time + length)
    src.connect(filter).connect(gain).connect(music.bus)
    src.start(time); src.stop(time + length + 0.02)
  }

  function scheduleMusic() {
    const track = TRACKS[music.track]
    if (!track || !audio || !music.bus) return
    const sixteenth = 60 / track.bpm / 4
    while (music.nextTime < audio.currentTime + 0.15) {
      const s = music.step % 16
      const t = music.nextTime
      if (track.pad && s === 0) {
        const chord = track.pad[music.bar % track.pad.length]
        chord.forEach((note) => tone(note, t, sixteenth * 17, track.padWave, track.padVol, sixteenth * 5))
      }
      const bass = track.bassLine?.[s]
      if (bass) tone(bass, t, sixteenth * 1.6, track.bass, track.bassVol)
      const note = track.melody?.[music.bar % track.melody.length][s]
      if (note) tone(note, t, sixteenth * track.leadLen, track.lead, track.leadVol, track.leadLen > 4 ? 0.06 : 0.01)
      if (track.drums === 'full') {
        if (s % 4 === 0 || s === 10) drum('kick', t)
        if (s === 4 || s === 12) drum('snare', t)
        if (s % 2 === 0) drum('hat', t)
      } else if (track.drums === 'light') {
        if (s === 0 || s === 8) drum('kick', t, 0.45)
        if (s % 4 === 2) drum('hat', t, 0.6)
      } else if (track.drums === 'soft') {
        if (s === 0 || s === 10) drum('kick', t, 0.4)
        if (s === 8) drum('snare', t, 0.25)
      } else if (track.drums === 'heart') {
        if (s === 0) drum('kick', t, 0.55)
        if (s === 2) drum('kick', t, 0.35)
      }
      music.nextTime += sixteenth
      music.step += 1
      if (music.step % 16 === 0) music.bar += 1
    }
  }

  function setMusic(name) {
    if (music.track === name) return
    try {
      musicOutput()
      if (audio.state === 'suspended') audio.resume()
      fadeOutBus(1.2)
      newBus(name === 'street' || name === 'boss' ? 0.3 : 1.5, TRACK_GAIN[name] || 1)
      music.track = name
      music.step = 0
      music.bar = 0
      music.nextTime = audio.currentTime + 0.08
      if (!music.timer) music.timer = window.setInterval(scheduleMusic, 30)
    } catch { /* audio indisponible */ }
  }

  function stopMusic() {
    music.track = null
    if (audio) fadeOutBus(0.4)
  }

  // Petit air de victoire joué une fois.
  function jingle(notes) {
    try {
      musicOutput()
      stopMusic()
      newBus(0)
      notes.forEach((note, i) => tone(note, audio.currentTime + 0.05 + i * 0.13, i === notes.length - 1 ? 0.7 : 0.16, 'square', 0.06))
    } catch { /* audio indisponible */ }
  }

  // Musique de l'écran titre : dès que le navigateur l'autorise (au premier geste au plus tard).
  const TITLE_EVENTS = ['pointerdown', 'keydown', 'touchstart']
  function startTitleMusic() {
    if (state.mode !== 'logo') { TITLE_EVENTS.forEach((type) => window.removeEventListener(type, startTitleMusic, true)); return }
    if (music.track === 'title' && audio) audio.resume().catch(() => {})
    else setMusic('title')
    if (audio && audio.state === 'running') {
      TITLE_EVENTS.forEach((type) => window.removeEventListener(type, startTitleMusic, true))
    }
  }

  // ─── Nom du héros ────────────────────────────────────────────────────────
  const playerName = 'Léon'
  const FULL_NAME = 'Léon Atangana'
  const fill = (text) => text.replaceAll('{nomComplet}', FULL_NAME).replaceAll('{nom}', playerName).replaceAll('{NOM}', playerName.toLocaleUpperCase('fr'))

  // ─── Histoire : tous les dialogues ───────────────────────────────────────
  // Chaque réplique : { bg | cine, left, right, speak: 'left' | 'right' | 'narrator', text, sms?, shake?, sfx? }
  // left / right : 'personnage:pose' (null pour retirer le personnage).
  const CHARS = {
    hero: { name: () => playerName, side: 'hero', sprite: { idle: 'hero-idle', angry: 'hero-angry', phone: 'hero-phone', victory: 'hero-victory', hurt: 'hero-hurt', tired: 'hero-tired', walk: 'hero-walk-1' }, faces: 'right' },
    grace: { name: () => 'Grâce', side: 'family', photo: 'portrait-grace' },
    maelle: { name: () => 'Maëlle', side: 'family', photo: 'portrait-maelle' },
    junior: { name: () => 'Junior', side: 'family', photo: 'portrait-junior' },
    rh: { name: () => 'Monsieur RH', side: 'foe', sprite: { idle: 'rh-idle', sms: 'rh-sms', angry: 'rh-angry', hurt: 'rh-hurt', surrender: 'rh-surrender', defeated: 'rh-defeated' }, faces: 'left' },
    intern: { name: () => 'Kévin, le stagiaire', side: 'foe', sprite: { idle: 'intern-walk-1', attack: 'intern-attack', dizzy: 'intern-dizzy' }, faces: 'left' },
    accountant: { name: () => 'Mme Ngo, comptable', side: 'foe', sprite: { idle: 'accountant-walk-1', attack: 'accountant-attack', dizzy: 'accountant-dizzy' }, faces: 'left' },
    guard: { name: () => 'Roger, le vigile', side: 'foe', sprite: { idle: 'guard-walk-1', attack: 'guard-attack', dizzy: 'guard-dizzy' }, faces: 'left' }
  }

  const SCRIPTS = {
    prologue: [
      { music: 'family', cine: 'scene-morning', speak: 'narrator', text: 'Douala, 6 h 45. Comme chaque matin, {nomComplet} prend le petit-déjeuner avec Grâce, sa femme, et leurs deux enfants, Maëlle et Junior.' },
      { bg: 'bg-home', left: 'hero:idle', right: 'grace', speak: 'right', text: 'Mange avant que la bouillie refroidisse, chéri ! C’est aujourd’hui ta grande présentation devant le directeur, non ?' },
      { speak: 'left', text: 'Oui ! Huit ans chez BigCorp… et aujourd’hui, je présente enfin mon projet. Je le sens bien, Grâce.' },
      { right: 'maelle', speak: 'right', text: 'Papa, papa ! Ce soir tu m’achètes le cartable avec les étoiles ? Tu avais promis !' },
      { left: 'hero:victory', speak: 'left', text: 'Promis, ma princesse. Ce soir, on fête ça en famille !' },
      { right: 'junior', speak: 'right', text: 'Et moi je veux des beignets ! Beaucoup de beignets !' },
      { music: 'tension', cine: 'scene-sms', speak: 'narrator', sfx: 'buzz', shake: true, text: 'Bzzz… Bzzz… Le téléphone de {nom} vibre sur la table. Un SMS de Monsieur RH.', sms: 'Bonjour M. Atangana. Suite à la réorganisation, votre contrat prend fin ce jour. Merci de ne plus vous présenter au bureau. Cordialement, Monsieur RH.' },
      { music: 'sad', bg: 'bg-home', left: 'hero:phone', right: 'grace', speak: 'left', text: '… Licencié. Par SMS. Après huit ans de loyaux services.' },
      { speak: 'right', text: 'Quoi ?! Ils n’ont même pas eu le courage de te le dire en face ? Et les enfants, {nom} ? L’école, le loyer…' },
      { music: 'determined', left: 'hero:angry', speak: 'left', shake: true, text: 'Ils vont me le dire en face. Je vais à BigCorp. Tout de suite !' },
      { speak: 'right', text: 'Alors prends ton sac : il est plein de carnets et de stylos. Montre-leur ce que vaut {nom} !' },
      { right: 'maelle', speak: 'right', text: 'Vas-y papa ! Tu es le plus fort !' },
      { cine: 'scene-angry', speak: 'narrator', text: 'Furieux, {nom} fonce vers BigCorp, son sac de carnets en bandoulière…' },
      { music: 'villain', bg: 'bg-lobby', left: 'rh:sms', right: 'intern:idle', speak: 'left', text: 'Allô, l’accueil ? Le licencié arrive. Il n’entre pas dans mon bureau. Envoyez TOUT le monde l’arrêter !' },
      { speak: 'right', text: 'Mais… monsieur, c’était le meilleur collègue de l’étage. C’est lui qui m’a appris à faire les photocopies recto verso…' },
      { left: 'rh:angry', speak: 'left', shake: true, text: 'Tu veux garder ton stage ? Alors obéis ! Et dis aux autres que le premier qui l’arrête aura une prime !' }
    ],
    wave1: [
      { left: 'hero:angry', right: 'intern:idle', speak: 'right', text: 'Désolé, {nom}… Le RH a dit que si je vous laisse passer, je perds mon stage. Et mon café gratuit.' },
      { speak: 'left', text: 'Je ne t’en veux pas, Kévin. Mais écarte-toi : un carnet, ça vole vite !' }
    ],
    wave2: [
      { left: 'hero:idle', right: 'accountant:idle', speak: 'right', text: '{nom} ! Le RH m’a promis une prime si je vous arrête. Rien de personnel, c’est la comptabilité.' },
      { speak: 'left', text: 'Une prime ? Promise par l’homme qui licencie par SMS ? Vérifiez bien vos comptes, madame Ngo.' },
      { right: 'accountant:attack', speak: 'right', text: 'Mes comptes sont toujours justes ! En position, tout le monde !' }
    ],
    wave3: [
      { left: 'hero:angry', right: 'guard:idle', speak: 'right', text: 'Halte ! Personne n’entre sans badge. Et le tien est désactivé depuis 6 h 47 ce matin.' },
      { speak: 'left', text: 'Alors j’entrerai sans badge, Roger. On a partagé tant de pauses café…' },
      { right: 'guard:attack', speak: 'right', shake: true, text: 'Le règlement, c’est le règlement ! CHAAARGE !' }
    ],
    wave4: [
      { left: 'hero:idle', right: 'guard:idle', speak: 'right', text: 'Cette fois, on est tous là, {nom}. Rentre chez toi, c’est fini.' },
      { left: 'hero:angry', speak: 'left', text: 'Ma famille compte sur moi. L’entrée est juste là… je ne recule plus !' }
    ],
    boss: [
      { music: 'villain', bg: 'bg-lobby', left: 'hero:angry', right: 'rh:idle', speak: 'right', text: 'Tiens donc… {nom}. Vous n’avez pas reçu mon SMS ? Je l’ai pourtant envoyé avec un émoji poli.' },
      { speak: 'left', text: 'Si. C’est pour ça que je suis là. Huit ans de travail, et vous me virez par texto ?!' },
      { speak: 'right', text: 'La réorganisation, mon cher. C’est la vie de l’entreprise. Rien de personnel.' },
      { speak: 'left', text: 'Alors réorganisons cette conversation. En face, comme des adultes !' },
      { music: 'boss', right: 'rh:angry', speak: 'right', shake: true, text: 'Sécurité ! … Personne ? Très bien. Je vais m’occuper de vous MOI-MÊME !' }
    ],
    ending: [
      { music: 'joy', bg: 'bg-lobby', left: 'hero:victory', right: 'rh:surrender', speak: 'right', text: 'D’accord, d’accord ! Je retire le SMS ! Revenez demain, on oublie tout, d’accord ?' },
      { speak: 'left', text: 'Non. Je ne reviendrai pas travailler pour quelqu’un qui méprise ses employés.' },
      { speak: 'right', text: 'Mais… qui va présenter le projet au directeur cet après-midi ?' },
      { left: 'hero:idle', speak: 'left', text: 'Envoyez-lui un SMS. Moi, je vais refaire mon CV et rejoindre une entreprise qui respecte ses équipes.' },
      { cine: 'scene-ending', speak: 'narrator', text: 'Les employés se relèvent en riant. Ils raccompagnent {nom} jusqu’à la sortie… sous les applaudissements.' },
      { music: 'family', bg: 'bg-home', left: 'hero:victory', right: 'grace', speak: 'narrator', text: 'Quelques semaines plus tard, grâce à un CV impeccable créé sur DouzCV, {nom} décroche un poste encore meilleur.' },
      { speak: 'right', text: 'Je suis tellement fière de toi, {nom}. Tu ne t’es jamais laissé abattre.' },
      { right: 'maelle', speak: 'right', text: 'Et mon cartable avec les étoiles, alors ?' },
      { speak: 'left', text: 'Deux cartables, ma princesse ! Et des beignets pour Junior !' }
    ]
  }

  // ─── Moteur de dialogues ─────────────────────────────────────────────────
  const vn = { steps: [], index: 0, typing: false, shown: 0, text: '', timer: 0, onDone: null, left: null, right: null, overGame: false }
  const vnEls = { bg: $('vn-bg'), left: $('vn-left'), right: $('vn-right'), box: $('vn-box'), name: $('vn-name'), text: $('vn-text'), phone: $('phone'), bubble: $('phone-bubble') }

  function runDialog(id, onDone, { overGame = false } = {}) {
    Object.assign(vn, { steps: SCRIPTS[id], index: 0, onDone, left: null, right: null, overGame })
    state.mode = 'dialog'
    keysReset()
    ui.vn.hidden = false
    ui.hud.hidden = true
    ui.pad.hidden = true
    vnEls.left.replaceChildren(); vnEls.right.replaceChildren()
    showStep()
  }

  function portrait(slot, spec, entering) {
    const el = slot === 'left' ? vnEls.left : vnEls.right
    if (!spec) { el.replaceChildren(); vn[slot] = null; return }
    const [id, pose = 'idle'] = spec.split(':')
    const char = CHARS[id]
    const changed = !vn[slot] || vn[slot].split(':')[0] !== id
    vn[slot] = spec
    const img = document.createElement('img')
    img.alt = ''
    if (char.photo) { img.className = 'photo'; img.src = src(char.photo) } else {
      img.className = `sprite face-${char.faces}`
      img.src = src(char.sprite[pose] || char.sprite.idle)
    }
    el.replaceChildren(img)
    if (changed && entering) {
      el.classList.remove('enter-left', 'enter-right'); void el.offsetWidth
      el.classList.add(slot === 'left' ? 'enter-left' : 'enter-right')
    }
  }

  function showStep() {
    const step = vn.steps[vn.index]
    // Décor : illustration plein écran, décor du jeu, ou partie en cours derrière.
    if (step.cine) {
      vnEls.bg.className = 'vn-bg is-cine'
      vnEls.bg.style.backgroundImage = `url(${src(step.cine)})`
      portrait('left', null); portrait('right', null)
    } else if (step.bg) {
      vnEls.bg.className = 'vn-bg'
      vnEls.bg.style.backgroundImage = `url(${src(step.bg)})`
    } else if (vn.index === 0 && vn.overGame) {
      vnEls.bg.className = 'vn-bg is-overlay'
      vnEls.bg.style.backgroundImage = ''
    }
    if ('left' in step) portrait('left', step.left, true)
    if ('right' in step) portrait('right', step.right, true)

    // Qui parle : son portrait s'allume, l'autre s'assombrit.
    const speaker = step.speak === 'narrator' ? null : vn[step.speak]
    for (const slot of ['left', 'right']) {
      const el = slot === 'left' ? vnEls.left : vnEls.right
      el.classList.toggle('is-speaking', step.speak === slot)
      el.classList.toggle('is-dim', Boolean(vn[slot]) && step.speak !== slot && step.speak !== 'narrator')
    }
    const char = speaker ? CHARS[speaker.split(':')[0]] : null
    vnEls.box.className = `vn-box${step.speak === 'right' ? ' is-right' : ''}${char ? ` is-${char.side}` : ' is-narrator'}`
    vnEls.name.textContent = char ? char.name() : ''

    vnEls.phone.hidden = !step.sms
    if (step.sms) vnEls.bubble.textContent = fill(step.sms)
    if (step.music) setMusic(step.music)
    if (step.sfx) sound(step.sfx)
    if (step.shake) { ui.vn.classList.remove('is-shaking'); void ui.vn.offsetWidth; ui.vn.classList.add('is-shaking') }

    vn.text = fill(step.text)
    vn.shown = 0
    vn.timer = 0
    vn.typing = true
    vnEls.box.classList.add('is-typing')
    renderText()
  }

  function renderText() {
    const done = vn.text.slice(0, vn.shown)
    const rest = vn.text.slice(vn.shown)
    vnEls.text.replaceChildren(document.createTextNode(done), Object.assign(document.createElement('span'), { className: 'rest', textContent: rest }))
  }

  function tickDialog(dt) {
    if (!vn.typing) return
    vn.timer += dt
    const perChar = 0.022
    let typed = false
    while (vn.timer >= perChar && vn.shown < vn.text.length) { vn.timer -= perChar; vn.shown += 1; typed = true }
    if (typed) { renderText(); if (vn.shown % 3 === 0) sound('type') }
    if (vn.shown >= vn.text.length) { vn.typing = false; vnEls.box.classList.remove('is-typing') }
  }

  function advanceDialog() {
    if (state.mode !== 'dialog') return
    if (vn.typing) { vn.shown = vn.text.length; vn.typing = false; vnEls.box.classList.remove('is-typing'); renderText(); return }
    vn.index += 1
    if (vn.index < vn.steps.length) showStep()
    else endDialog()
  }

  function endDialog() {
    if (state.mode !== 'dialog') return
    ui.vn.hidden = true
    vnEls.phone.hidden = true
    const done = vn.onDone
    vn.onDone = null
    if (done) done()
  }

  ui.vn.addEventListener('click', (event) => { if (event.target.id !== 'vn-skip') advanceDialog() })
  $('vn-skip').addEventListener('click', endDialog)

  // ─── Commandes ───────────────────────────────────────────────────────────
  const keys = { up: false, down: false, left: false, right: false, notebook: false, pens: false, jump: false }
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', KeyZ: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left',
    ArrowRight: 'right', KeyD: 'right', KeyJ: 'notebook', KeyK: 'pens', ShiftLeft: 'pens', ShiftRight: 'pens', Space: 'jump', KeyL: 'jump'
  }
  const keysReset = () => Object.keys(keys).forEach((key) => { keys[key] = false })

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') { toggleSound(); return }
    if (state.mode === 'logo') { leaveLogo(); return }
    if (state.mode === 'dialog') {
      if (['Enter', 'Space', 'KeyJ', 'ArrowRight'].includes(event.code)) { event.preventDefault(); advanceDialog() }
      if (event.code === 'Escape') endDialog()
      return
    }
    if (event.code === 'KeyP' || event.code === 'Escape') { togglePause(); return }
    const key = KEYMAP[event.code]
    if (key && state.mode === 'play') { keys[key] = true; event.preventDefault() }
  })
  window.addEventListener('keyup', (event) => { const key = KEYMAP[event.code]; if (key) keys[key] = false })
  window.addEventListener('blur', () => { keysReset(); if (state.mode === 'play') togglePause() })

  // Boutons d'action tactiles (appui maintenu).
  ui.pad.querySelectorAll('[data-key]').forEach((button) => {
    const key = button.dataset.key
    const press = (down) => (event) => { event.preventDefault(); keys[key] = down; button.classList.toggle('is-down', down) }
    button.addEventListener('pointerdown', press(true))
    button.addEventListener('pointerup', press(false))
    button.addEventListener('pointercancel', press(false))
    button.addEventListener('pointerleave', press(false))
  })

  // Joystick virtuel : il apparaît là où le pouce se pose, dans la moitié gauche de l'écran.
  const joystick = { id: null, x: 0, y: 0 }
  const stickZone = $('stick-zone')
  const stickBase = $('stick-base')
  const stickKnob = $('stick-knob')
  function moveStick(event) {
    const rect = stickZone.getBoundingClientRect()
    const radius = Math.max(40, rect.height * 0.16)
    let dx = event.clientX - joystick.x
    let dy = event.clientY - joystick.y
    const length = Math.hypot(dx, dy)
    if (length > radius) { dx = (dx / length) * radius; dy = (dy / length) * radius }
    stickKnob.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)'
    const nx = dx / radius
    const ny = dy / radius
    keys.left = nx < -0.32; keys.right = nx > 0.32; keys.up = ny < -0.38; keys.down = ny > 0.38
  }
  stickZone.addEventListener('pointerdown', (event) => {
    if (joystick.id !== null) return
    event.preventDefault()
    joystick.id = event.pointerId
    joystick.x = event.clientX; joystick.y = event.clientY
    const rect = stickZone.getBoundingClientRect()
    stickBase.style.left = (event.clientX - rect.left) + 'px'
    stickBase.style.top = (event.clientY - rect.top) + 'px'
    stickBase.classList.add('is-active')
    stickZone.setPointerCapture?.(event.pointerId)
    moveStick(event)
  })
  stickZone.addEventListener('pointermove', (event) => { if (event.pointerId === joystick.id) moveStick(event) })
  const releaseStick = (event) => {
    if (event.pointerId !== joystick.id) return
    joystick.id = null
    keys.left = keys.right = keys.up = keys.down = false
    stickKnob.style.transform = ''
    stickBase.classList.remove('is-active')
  }
  stickZone.addEventListener('pointerup', releaseStick)
  stickZone.addEventListener('pointercancel', releaseStick)

  const isTouch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
  document.body.classList.toggle('is-touch', isTouch)
  // Téléphone en portrait : le jeu se met en pause et invite à tourner l'écran.
  const portraitQuery = window.matchMedia('(orientation: portrait)')
  portraitQuery.addEventListener?.('change', () => { if (portraitQuery.matches && isTouch && state.mode === 'play') togglePause() })

  // ─── État du jeu ─────────────────────────────────────────────────────────
  const state = {
    mode: 'logo', scene: 'street', time: 0, score: 0, camX: 0, waveIndex: 0, waveActive: false, waveKos: 0, pending: 0,
    shake: 0, banner: null, run: 0, checkpoint: 'street', seen: new Set(), groundTop: GROUNDS.street[0], groundBottom: GROUNDS.street[1]
  }
  let hero = null
  let enemies = []
  let shots = []
  let foeShots = []
  let pickups = []
  let effects = []
  let boss = null

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
  const rand = (min, max) => min + Math.random() * (max - min)
  const depthScale = (y) => 0.86 + 0.14 * ((y - state.groundTop) / (state.groundBottom - state.groundTop))
  const screenX = (x) => x - state.camX

  function setScene(scene) {
    state.scene = scene
    ;[state.groundTop, state.groundBottom] = GROUNDS[scene]
  }

  // ─── Décor de la rue : 3 tronçons de rue (un sur deux en miroir) puis l'entrée de BigCorp ───
  const STREET_SRC_END = 1340 // dans l'image source : rue jusqu'ici, ensuite l'immeuble BigCorp
  const DOOR_SRC_X = 1720 // milieu des portes vitrées
  const street = { seg: 1095, company: 539, width: 3824, door: 3595 }
  function measureStreet() {
    const img = images['bg-street']
    if (!ready('bg-street')) return
    const k = H / img.naturalHeight
    street.seg = STREET_SRC_END * k
    street.company = (img.naturalWidth - STREET_SRC_END) * k
    street.width = street.seg * 3 + street.company
    street.door = street.seg * 3 + (DOOR_SRC_X - STREET_SRC_END) * k
  }

  function drawBackground() {
    if (state.scene === 'lobby') { if (ready('bg-lobby')) ctx.drawImage(images['bg-lobby'], 0, 0, W, H); return }
    const img = images['bg-street']
    if (!ready('bg-street')) { ctx.fillStyle = '#C9C2B6'; ctx.fillRect(0, 0, W, H); return }
    const { seg } = street
    for (let i = 0; i < 3; i += 1) {
      const x = Math.floor(i * seg - state.camX)
      if (x > W || x + seg < 0) continue
      ctx.save()
      if (i % 2) { ctx.translate(x + seg, 0); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, STREET_SRC_END, img.naturalHeight, 0, 0, seg + 1, H) } else {
        ctx.drawImage(img, 0, 0, STREET_SRC_END, img.naturalHeight, x, 0, seg + 1, H)
      }
      ctx.restore()
    }
    const cx = Math.floor(3 * seg - state.camX)
    if (cx < W) ctx.drawImage(img, STREET_SRC_END, 0, img.naturalWidth - STREET_SRC_END, img.naturalHeight, cx, 0, street.company + 1, H)
  }

  // ─── Dessin des personnages ──────────────────────────────────────────────
  // Image posée sur ses pieds (x, y = sol). baseFacing : sens de l'image d'origine (1 = droite).
  function drawCharacter(name, family, x, y, facing, baseFacing, { alpha = 1, flash = false, groundY = y } = {}) {
    if (!ready(name)) return
    const img = images[name]
    const [ref, height] = SIZES[family]
    const scale = (height / images[ref].naturalHeight) * depthScale(groundY)
    const w = img.naturalWidth * scale
    const h = img.naturalHeight * scale
    const anchor = (anchors[name] ?? 0.5) * w
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(Math.round(x), Math.round(y))
    if (facing !== baseFacing) ctx.scale(-1, 1)
    if (flash) ctx.filter = 'brightness(2.2)'
    ctx.drawImage(img, -anchor, -h, w, h)
    ctx.restore()
  }

  function shadow(x, y, w) {
    ctx.fillStyle = 'rgba(0,0,0,.28)'
    ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.2, 0, 0, Math.PI * 2); ctx.fill()
  }

  function addEffect(type, x, y, text = '') { effects.push({ type, x, y, text, life: type === 'text' ? 0.9 : type === 'dust' ? 0.35 : 0.5, age: 0 }) }
  function showBanner(text, duration = 1.6) { state.banner = { text: fill(text), life: duration } }

  // ─── Le héros ────────────────────────────────────────────────────────────
  function newHero() {
    return { x: 120, y: 490, z: 0, vz: 0, hp: HERO.maxHp, pens: HERO.pens, facing: 1, cooldown: 0, pose: 'idle', poseTime: 0, hurt: 0, walk: 0, moving: false, runTime: 0, jumpHeld: false }
  }

  function heroPose() {
    if (hero.hp <= 0) return 'hero-tired'
    if (hero.hurt > HERO.invulnerable - 0.35) return 'hero-hurt'
    if (hero.pose === 'notebook') return 'hero-throw-notebook'
    if (hero.pose === 'pens') return 'hero-throw-pens'
    if (hero.pose === 'victory') return 'hero-victory'
    if (hero.z > 4) return 'hero-jump'
    if (hero.pose === 'angry') return 'hero-angry'
    if (hero.runTime > RUN_AFTER) return 'hero-run'
    if (hero.moving) return Math.floor(hero.walk * 6) % 2 ? 'hero-walk-2' : 'hero-walk-1'
    if (hero.hp <= 2) return 'hero-tired' // à bout de souffle
    return 'hero-idle'
  }

  function updateHero(dt) {
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
    const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0)
    hero.moving = Boolean(dx || dy)
    const norm = dx && dy ? Math.SQRT1_2 : 1
    // Course : en avançant sans s'arrêter, Léon accélère.
    hero.runTime = dx ? hero.runTime + dt : 0
    const sprint = hero.runTime > RUN_AFTER ? 1.3 : 1
    hero.x += dx * HERO.speed * sprint * norm * dt
    hero.y += dy * HERO.speed * 0.7 * norm * dt
    if (dx) hero.facing = dx
    hero.walk += hero.moving ? dt : 0
    hero.y = clamp(hero.y, state.groundTop, state.groundBottom)
    const minX = state.camX + 50
    const maxX = state.scene === 'street' ? (state.waveActive ? state.camX + W - 50 : street.door + 40) : W - 60
    hero.x = clamp(hero.x, minX, maxX)

    // Saut : esquive les gobelets, les lettres, le tampon et les charges.
    if (keys.jump && !hero.jumpHeld && hero.z === 0 && hero.hp > 0) { hero.vz = JUMP_SPEED; sound('jump') }
    hero.jumpHeld = keys.jump
    if (hero.z > 0 || hero.vz > 0) {
      hero.vz -= GRAVITY * dt
      hero.z += hero.vz * dt
      if (hero.z <= 0) { hero.z = 0; hero.vz = 0; addEffect('dust', hero.x, hero.y); sound('land') }
    }

    hero.cooldown -= dt
    hero.poseTime -= dt
    hero.hurt = Math.max(0, hero.hurt - dt)
    if (hero.poseTime <= 0 && hero.pose !== 'victory') hero.pose = 'idle'

    if (keys.notebook && hero.cooldown <= 0) {
      shots.push({ kind: 'notebook', x: hero.x + hero.facing * 46, y: hero.y, vx: hero.facing * 650, damage: 1, spin: 0, life: 1.6 })
      Object.assign(hero, { cooldown: 0.32, pose: 'notebook', poseTime: 0.22 })
      sound('throw')
    } else if (keys.pens && hero.cooldown <= 0 && hero.pens >= 3) {
      hero.pens -= 3
      for (const lane of [-30, 0, 30]) shots.push({ kind: 'pen', x: hero.x + hero.facing * 46, y: clamp(hero.y + lane, state.groundTop, state.groundBottom), vx: hero.facing * 800, damage: 1, spin: 0, life: 1.2 })
      Object.assign(hero, { cooldown: 0.5, pose: 'pens', poseTime: 0.25 })
      sound('pens')
      updateHud()
    } else if (keys.pens && hero.pens < 3 && !state.emptyWarned) {
      addEffect('text', hero.x, hero.y - 200, 'Plus de stylos !')
      state.emptyWarned = true
    }
    if (!keys.pens) state.emptyWarned = false
  }

  function damageHero(amount) {
    if (hero.hurt > 0 || hero.hp <= 0 || state.mode !== 'play') return
    hero.hp = Math.max(0, hero.hp - amount)
    hero.hurt = HERO.invulnerable
    state.shake = 0.25
    sound('hurt')
    updateHud()
    if (hero.hp <= 0) window.setTimeout(gameOver, 900)
  }

  // ─── Adversaires ─────────────────────────────────────────────────────────
  // Les adversaires arrivent toujours devant le héros (à droite, dans le sens de la marche),
  // hors de l'écran et à bonne distance de lui.
  function spawnEnemy(type) {
    const def = ENEMY_TYPES[type]
    const x = Math.max(state.camX + W + rand(50, 220), (hero ? hero.x : 0) + 320)
    enemies.push({ type, def, x, y: rand(state.groundTop, state.groundBottom), hp: def.hp, state: 'walk', timer: rand(0.5, 1.5), facing: -1, walk: rand(0, 1), hit: 0, attack: 0 })
  }

  function updateEnemies(dt) {
    for (const e of enemies) {
      e.hit = Math.max(0, e.hit - dt)
      e.attack = Math.max(0, e.attack - dt)
      e.timer -= dt
      if (e.state === 'dizzy') { if (e.timer <= 0) { e.state = 'flee'; e.facing = 1 } continue }
      if (e.state === 'flee') { e.x += 270 * dt; e.walk += dt; continue }
      const dx = hero.x - e.x
      const dy = hero.y - e.y
      e.facing = dx < 0 ? -1 : 1
      const reach = e.def.charge ? 84 : 66
      const speed = e.def.speed * (e.state === 'charge' ? 2.6 : 1)
      if (e.def.ranged && Math.abs(dx) < 430 && Math.abs(dx) > 170 && Math.abs(dy) < 26 && e.timer <= 0) {
        foeShots.push({ kind: 'coffee-cup', x: e.x + e.facing * 34, y: e.y, vx: e.facing * 360, damage: 1, spin: 0, life: 2 })
        e.attack = 0.4
        e.timer = rand(1.7, 2.7)
      } else if (e.def.charge && e.state !== 'charge' && Math.abs(dx) < 360 && Math.abs(dy) < 22 && e.timer <= 0) {
        e.state = 'charge'; e.timer = 0.9; e.attack = 0.9
      }
      if (e.state === 'charge' && e.timer <= 0) { e.state = 'walk'; e.timer = rand(1.2, 2) }
      if (Math.abs(dx) > reach - 10) { e.x += Math.sign(dx) * speed * dt; e.walk += dt }
      if (Math.abs(dy) > 8) { e.y += Math.sign(dy) * speed * 0.5 * dt; e.walk += dt * 0.5 }
      if (Math.abs(dx) < reach && Math.abs(dy) < 24 && hero.z < AIRBORNE && (e.attack <= 0 || e.state === 'charge')) {
        damageHero(e.def.damage)
        e.attack = 1.1
        if (e.state === 'charge') { e.state = 'walk'; e.timer = 1.6 }
      }
      e.y = clamp(e.y, state.groundTop, state.groundBottom)
    }
    enemies = enemies.filter((e) => !(e.state === 'flee' && e.x > state.camX + W + 160))
  }

  function hitEnemy(e, damage) {
    e.hp -= damage
    e.hit = 0.16
    addEffect('pow', e.x, e.y - 110 * depthScale(e.y))
    sound('hit')
    if (e.hp <= 0 && e.state !== 'dizzy') {
      e.state = 'dizzy'; e.timer = 1.3
      if (state.scene === 'street') state.waveKos += 1
      state.score += e.def.score
      addEffect('text', e.x, e.y - 200, `+${e.def.score}`)
      sound('ko')
      const roll = Math.random()
      const kind = roll < 0.18 ? 'coffee' : roll < 0.4 ? 'pen-case' : roll < 0.52 ? 'notebooks-pack' : null
      if (kind) pickups.push({ kind, x: e.x, y: e.y, age: 0 })
      updateHud()
    }
  }

  // ─── Monsieur RH ─────────────────────────────────────────────────────────
  function startBoss(withDialog = true) {
    setScene('lobby')
    state.camX = 0
    state.checkpoint = 'boss'
    hero.x = 160; hero.y = 480; hero.facing = 1; hero.pose = 'idle'
    hero.hp = HERO.maxHp // reprend son souffle avant le combat final
    hero.pens = Math.max(hero.pens, 18)
    enemies = []; shots = []; foeShots = []; pickups = []; effects = []
    boss = { x: BOSS_HOME, y: 470, hp: 34, maxHp: 34, timer: 1.6, vy: 70, hit: 0, pose: 'idle', poseTime: 0, summon: 8, defeated: false, volley: 0, enraged: false, charge: 'none', chargeTime: 0, chargeIn: 6 }
    ui.stage.textContent = 'Le hall'
    updateHud()
    render(0)
    const fight = () => { setMusic('boss'); state.mode = 'play'; showHud(); Object.assign(hero, { pose: 'angry', poseTime: 1 }); ui.bossBar.hidden = false; showBanner('MONSIEUR RH !', 1.8); sound('boss'); last = performance.now() }
    if (withDialog && !state.seen.has('boss')) { state.seen.add('boss'); runDialog('boss', fight, { overGame: true }) } else fight()
  }

  // Monsieur RH : phase 1 (lettres et tampon), phase 2 sous la moitié de sa vie (tirs plus rapides,
  // éventails de 3 lettres, double tampon et charge à travers le hall, qu'il faut sauter).
  const BOSS_HOME = 800
  function updateBoss(dt) {
    if (!boss || boss.defeated) return
    boss.hit = Math.max(0, boss.hit - dt)
    boss.poseTime -= dt
    if (boss.poseTime <= 0) boss.pose = 'idle'
    const enraged = boss.hp < boss.maxHp / 2
    if (enraged && !boss.enraged) { boss.enraged = true; boss.chargeIn = 2; showBanner('MONSIEUR RH S’ÉNERVE !', 1.6); sound('boss') }

    // Charge (phase 2) : annonce, course vers Léon, retour à sa place.
    if (boss.charge !== 'none') {
      boss.chargeTime -= dt
      if (boss.charge === 'windup' && boss.chargeTime <= 0) { boss.charge = 'dash'; sound('stamp') }
      else if (boss.charge === 'dash') {
        boss.x -= 640 * dt
        if (Math.abs(boss.x - hero.x) < 70 && Math.abs(boss.y - hero.y) < 34 && hero.z < AIRBORNE) damageHero(2)
        if (boss.x < 90) boss.charge = 'back'
      } else if (boss.charge === 'back') {
        boss.x += 260 * dt
        if (boss.x >= BOSS_HOME) { boss.x = BOSS_HOME; boss.charge = 'none'; boss.chargeIn = rand(5.5, 7.5); boss.timer = 1 }
      }
      return
    }

    boss.y += boss.vy * (enraged ? 1.6 : 1) * dt
    if (boss.y < state.groundTop + 20 || boss.y > state.groundBottom) { boss.vy *= -1; boss.y = clamp(boss.y, state.groundTop + 20, state.groundBottom) }

    if (enraged) {
      boss.chargeIn -= dt
      if (boss.chargeIn <= 0) {
        // Il se met sur la ligne de Léon et prévient avant de foncer.
        boss.y = clamp(hero.y, state.groundTop + 20, state.groundBottom)
        boss.charge = 'windup'; boss.chargeTime = 0.75
        addEffect('text', boss.x, boss.y - 270, 'ATTENTION !')
        return
      }
    }

    boss.timer -= dt
    if (boss.timer <= 0) {
      if (Math.random() < 0.6) {
        boss.volley += 1
        const spread = enraged ? (boss.volley % 2 ? [-70, 0, 70] : [-40, 40]) : (boss.volley % 3 === 0 ? [-65, 0, 65] : [-60, 60])
        for (const lane of spread) foeShots.push({ kind: 'letter', x: boss.x - 60, y: clamp(boss.y + lane, state.groundTop, state.groundBottom), vx: enraged ? -320 : -280, damage: 1, spin: 0, life: 4 })
        boss.pose = 'letters'
      } else {
        const lanes = enraged ? [0, hero.y > boss.y ? -50 : 50] : [0]
        lanes.forEach((offset, i) => foeShots.push({ kind: 'stamp', x: boss.x - 60 - i * 40, y: clamp(hero.y + offset, state.groundTop, state.groundBottom), vx: -470, damage: 2, spin: 0, life: 3 }))
        boss.pose = 'stamp'
      }
      boss.poseTime = 0.45
      boss.timer = enraged ? rand(1.0, 1.45) : rand(1.5, 2.1)
      sound('throw')
    }
    boss.summon -= dt
    if (boss.summon <= 0) {
      const count = enraged ? 2 : 1
      for (let i = 0; i < count; i += 1) {
        spawnEnemy(Math.random() < 0.5 ? 'intern' : Math.random() < 0.7 ? 'accountant' : 'guard')
        enemies[enemies.length - 1].x = W + 40 + i * 80
      }
      boss.summon = enraged ? 8 : 10
      boss.pose = 'sms'; boss.poseTime = 0.9
      addEffect('text', boss.x, boss.y - 260, 'Renforts !')
    }
  }

  function hitBoss(damage) {
    const before = boss.hp
    boss.hp = Math.max(0, boss.hp - damage)
    boss.hit = 0.15
    addEffect('pow', boss.x, boss.y - 140)
    sound('hit')
    state.score += 20
    for (const mark of [boss.maxHp * 3 / 4, boss.maxHp / 2, boss.maxHp / 4]) {
      if (before > mark && boss.hp <= mark) pickups.push({ kind: 'coffee', x: 320, y: rand(state.groundTop + 20, state.groundBottom), age: 0 })
    }
    updateHud()
    if (boss.hp <= 0 && !boss.defeated) {
      boss.defeated = true
      boss.pose = 'defeated'
      enemies.forEach((e) => { e.state = 'dizzy'; e.timer = 2 })
      foeShots = []
      state.score += 2000
      hero.pose = 'victory'
      jingle([72, 76, 79, 84, 79, 84, 88])
      showBanner('VICTOIRE !', 2)
      updateHud()
      const run = state.run
      window.setTimeout(() => { if (state.run === run && state.mode === 'play') { setMusic('joy'); runDialog('ending', showEnd) } }, 2600)
    }
  }

  // ─── Projectiles et bonus ────────────────────────────────────────────────
  function updateShots(dt) {
    for (const s of shots) {
      s.x += s.vx * dt; s.spin += dt * 14; s.life -= dt
      for (const e of enemies) {
        if (e.state === 'dizzy' || e.state === 'flee' || s.life <= 0) continue
        if (Math.abs(s.x - e.x) < 36 && Math.abs(s.y - e.y) < 26) { hitEnemy(e, s.damage); s.life = 0 }
      }
      if (boss && !boss.defeated && s.life > 0 && Math.abs(s.x - boss.x) < 56 && Math.abs(s.y - boss.y) < 36) { hitBoss(s.damage); s.life = 0 }
    }
    shots = shots.filter((s) => s.life > 0 && s.x > state.camX - 60 && s.x < state.camX + W + 60)

    for (const s of foeShots) {
      s.x += s.vx * dt; s.spin += dt * 9; s.life -= dt
      if (Math.abs(s.x - hero.x) < 30 && Math.abs(s.y - hero.y) < 24 && hero.z < AIRBORNE) { damageHero(s.damage); s.life = 0 }
    }
    foeShots = foeShots.filter((s) => s.life > 0)

    for (const p of pickups) {
      p.age += dt
      if (Math.abs(p.x - hero.x) < 42 && Math.abs(p.y - hero.y) < 30) {
        p.taken = true
        sound('pickup')
        if (p.kind === 'coffee') { hero.hp = Math.min(HERO.maxHp, hero.hp + 2); addEffect('text', p.x, p.y - 80, 'Café ! +1 cœur') }
        if (p.kind === 'pen-case') { hero.pens += 15; addEffect('text', p.x, p.y - 80, '+15 stylos') }
        if (p.kind === 'notebooks-pack') { hero.pens += 9; state.score += 50; addEffect('text', p.x, p.y - 80, '+9 stylos +50') }
        updateHud()
      }
    }
    pickups = pickups.filter((p) => !p.taken && p.age < 12)
  }

  // ─── Rue : vagues et progression ─────────────────────────────────────────
  function updateStreet() {
    const wave = WAVES[state.waveIndex]
    if (!state.waveActive && wave && hero.x >= wave.x) {
      state.waveActive = true
      state.camLock = clamp(wave.x - 300, 0, street.width - W)
      state.pending = wave.foes.length
      state.waveKos = 0
      ui.stage.textContent = wave.label
      const run = state.run
      const go = () => {
        state.mode = 'play'; showHud(); last = performance.now()
        Object.assign(hero, { pose: 'angry', poseTime: 0.9 })
        showBanner(wave.label.toUpperCase())
        wave.foes.forEach((type, i) => window.setTimeout(() => { if (state.run === run && state.waveActive) spawnEnemy(type) }, i * 650))
      }
      if (!state.seen.has(wave.dialog)) { state.seen.add(wave.dialog); keysReset(); render(0); runDialog(wave.dialog, go, { overGame: true }) } else go()
      return
    }
    if (state.waveActive) {
      state.camX += (state.camLock - state.camX) * 0.1
      if (state.waveKos >= state.pending) {
        state.waveActive = false
        state.waveIndex += 1
        const done = state.waveIndex >= WAVES.length
        showBanner(done ? 'BIGCORP EST LÀ ! ➜' : 'EN AVANT ! ➜')
        ui.stage.textContent = done ? 'Entrez !' : 'En route'
      }
    } else {
      state.camX += (clamp(hero.x - 330, 0, street.width - W) - state.camX) * 0.12
    }
    if (state.waveIndex >= WAVES.length && hero.x >= street.door - 10) startBoss()
  }

  // ─── Dessin ──────────────────────────────────────────────────────────────
  const PROJECTILE_SIZE = { notebook: 40, pen: 11, 'coffee-cup': 34, letter: 38, stamp: 36 }
  function drawProjectile(s) {
    const x = screenX(s.x)
    const y = s.y - 96 * depthScale(s.y)
    shadow(x, s.y, 12)
    if (!ready(s.kind)) return
    const img = images[s.kind]
    const h = PROJECTILE_SIZE[s.kind]
    const w = h * img.naturalWidth / img.naturalHeight
    ctx.save(); ctx.translate(x, y)
    if (s.kind === 'pen') { if (s.vx < 0) ctx.scale(-1, 1) } else ctx.rotate(s.spin)
    ctx.drawImage(img, -w / 2, -h / 2, w, h)
    ctx.restore()
  }

  function drawPickup(p) {
    if (p.age > 9 && Math.floor(p.age * 8) % 2) return // clignote avant de disparaître
    const x = screenX(p.x)
    const bob = Math.sin(p.age * 5) * 4
    shadow(x, p.y, 18)
    if (!ready(p.kind)) return
    const img = images[p.kind]
    const h = 44
    const w = h * img.naturalWidth / img.naturalHeight
    ctx.drawImage(img, x - w / 2, p.y - h - 6 + bob, w, h)
  }

  function drawHero() {
    const x = screenX(hero.x)
    const blink = hero.hurt > 0 && Math.floor(hero.hurt * 14) % 2 === 0
    shadow(x, hero.y, 40 * depthScale(hero.y) * Math.max(0.45, 1 - hero.z / 260))
    const bob = hero.runTime > RUN_AFTER ? Math.abs(Math.sin(hero.walk * 14)) * 5 : 0
    drawCharacter(heroPose(), 'hero', x, hero.y + 3 - hero.z - bob, hero.facing, 1, { alpha: blink ? 0.4 : 1, groundY: hero.y })
  }

  function drawEnemy(e) {
    const x = screenX(e.x)
    shadow(x, e.y, (e.type === 'guard' ? 44 : 34) * depthScale(e.y))
    const frame = Math.floor(e.walk * 6) % 2 ? 2 : 1
    const pose = e.state === 'dizzy' ? 'dizzy' : (e.attack > 0.7 || e.state === 'charge') ? 'attack' : `walk-${frame}`
    drawCharacter(`${e.type}-${pose}`, e.type, x, e.y + 3, e.facing, -1, { flash: e.hit > 0 })
    const top = e.y - SIZES[e.type][1] * depthScale(e.y)
    if (e.state !== 'dizzy' && e.state !== 'flee' && e.hp < e.def.hp) {
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x - 24, top - 12, 48, 6)
      ctx.fillStyle = '#E5484D'; ctx.fillRect(x - 24, top - 12, 48 * (e.hp / e.def.hp), 6)
    }
  }

  function drawBoss() {
    if (!boss) return
    const x = screenX(boss.x)
    shadow(x, boss.y, 52 * depthScale(boss.y))
    const map = { idle: 'rh-idle', letters: 'rh-throw-letters', stamp: 'rh-throw-stamp', sms: 'rh-sms', defeated: 'rh-defeated' }
    let name = map[boss.pose]
    if (boss.defeated) name = 'rh-defeated'
    else if (boss.hit > 0) name = 'rh-hurt'
    else if (boss.charge !== 'none' || (boss.enraged && boss.pose === 'idle')) name = 'rh-angry'
    drawCharacter(name, 'rh', x, boss.y + 3, -1, -1, { flash: boss.hit > 0 })
  }

  function drawEffects(dt) {
    for (const fx of effects) {
      fx.age += dt
      const x = screenX(fx.x)
      const t = fx.age / fx.life
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - t)
      if (fx.type === 'dust') {
        ctx.fillStyle = 'rgba(200, 190, 170, .7)'
        for (const dx of [-26, -12, 12, 26]) { ctx.beginPath(); ctx.arc(x + dx * (1 + t), fx.y - 4 - t * 10, 9 * (1 - t * 0.5), 0, Math.PI * 2); ctx.fill() }
      } else if (fx.type === 'pow') {
        ctx.translate(x, fx.y); ctx.scale(0.7 + t * 0.8, 0.7 + t * 0.8)
        ctx.fillStyle = '#FFE14D'; ctx.strokeStyle = '#0B1320'; ctx.lineWidth = 3
        ctx.beginPath(); for (let p = 0; p < 16; p += 1) { const r = p % 2 ? 11 : 24; const a = (p * Math.PI) / 8; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) } ctx.closePath(); ctx.fill(); ctx.stroke()
        ctx.fillStyle = '#0B1320'; ctx.font = '14px Anton, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PAF', 0, 5)
      } else {
        ctx.fillStyle = '#FFE14D'; ctx.strokeStyle = '#0B1320'; ctx.lineWidth = 5; ctx.font = '24px Anton, Impact, sans-serif'; ctx.textAlign = 'center'
        ctx.strokeText(fx.text, x, fx.y - t * 44); ctx.fillText(fx.text, x, fx.y - t * 44)
      }
      ctx.restore()
    }
    effects = effects.filter((fx) => fx.age < fx.life)
  }

  function drawBanner(dt) {
    if (!state.banner) return
    state.banner.life -= dt
    if (state.banner.life <= 0) { state.banner = null; return }
    ctx.save(); ctx.globalAlpha = Math.min(1, state.banner.life * 2)
    ctx.font = '62px Anton, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 9
    ctx.strokeStyle = '#0B1320'; ctx.fillStyle = '#FFE14D'
    ctx.strokeText(state.banner.text, W / 2, 200); ctx.fillText(state.banner.text, W / 2, 200)
    ctx.restore()
  }

  // Flèche « avancez » quand la voie est libre.
  function drawGoArrow() {
    if (state.scene !== 'street' || state.waveActive || state.mode !== 'play') return
    const pulse = Math.sin(state.time * 6) * 8
    ctx.save()
    ctx.fillStyle = '#FFE14D'; ctx.strokeStyle = '#0B1320'; ctx.lineWidth = 4
    ctx.translate(W - 80 + pulse, 300)
    ctx.beginPath(); ctx.moveTo(-30, -18); ctx.lineTo(4, -18); ctx.lineTo(4, -34); ctx.lineTo(36, 0); ctx.lineTo(4, 34); ctx.lineTo(4, 18); ctx.lineTo(-30, 18); ctx.closePath()
    ctx.fill(); ctx.stroke()
    ctx.restore()
  }

  function render(dt) {
    ctx.save()
    if (state.shake > 0) ctx.translate(rand(-6, 6) * state.shake * 4, rand(-4, 4) * state.shake * 4)
    drawBackground()
    for (const p of pickups) drawPickup(p)
    const actors = enemies.map((e) => ({ y: e.y, draw: () => drawEnemy(e) }))
    if (hero) actors.push({ y: hero.y, draw: drawHero })
    if (boss) actors.push({ y: boss.y, draw: drawBoss })
    actors.sort((a, b) => a.y - b.y).forEach((actor) => actor.draw())
    for (const s of foeShots) drawProjectile(s)
    for (const s of shots) drawProjectile(s)
    drawEffects(dt)
    drawGoArrow()
    drawBanner(dt)
    ctx.restore()
  }

  // ─── Boucle principale ───────────────────────────────────────────────────
  let last = performance.now()
  function step(dt) {
    state.time += dt
    state.shake = Math.max(0, state.shake - dt)
    if (hero.hp > 0) updateHero(dt)
    if (state.scene === 'street') updateStreet()
    if (state.mode !== 'play') return
    updateEnemies(dt)
    updateBoss(dt)
    updateShots(dt)
    render(dt)
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (state.mode === 'play' && hero) step(dt)
    else if (state.mode === 'dialog') tickDialog(dt)
    requestAnimationFrame(frame)
  }

  // ─── Barre d'informations ────────────────────────────────────────────────
  function showHud() { ui.hud.hidden = false; ui.pad.hidden = !isTouch }
  function updateHud() {
    if (!hero) return
    const hearts = []
    for (let i = 0; i < HERO.maxHp / 2; i += 1) {
      const img = document.createElement('img')
      img.src = src('heart'); img.alt = ''
      const value = hero.hp - i * 2
      if (value <= 0) img.className = 'is-empty'
      else if (value === 1) img.className = 'is-half'
      hearts.push(img)
    }
    ui.hearts.replaceChildren(...hearts)
    ui.hearts.setAttribute('aria-label', `Vie : ${hero.hp / 2} cœurs sur ${HERO.maxHp / 2}`)
    ui.pens.textContent = hero.pens
    ui.score.textContent = state.score
    ui.heroName.textContent = FULL_NAME
    if (boss) ui.bossLife.style.width = `${(boss.hp / boss.maxHp) * 100}%`
  }

  // ─── Écrans ──────────────────────────────────────────────────────────────
  function hideScreens() { [ui.logo, ui.pause, ui.over, ui.end].forEach((s) => { s.hidden = true }); ui.vn.hidden = true }

  function resetRun() {
    hero = newHero()
    enemies = []; shots = []; foeShots = []; pickups = []; effects = []; boss = null
    setScene('street')
    Object.assign(state, { time: 0, camX: 0, waveIndex: 0, waveActive: false, waveKos: 0, shake: 0, banner: null, run: state.run + 1, checkpoint: 'street' })
    ui.bossBar.hidden = true
    ui.stage.textContent = 'En route'
    updateHud()
  }

  function startStreet() {
    hideScreens()
    resetRun()
    state.mode = 'play'
    showHud()
    setMusic('street')
    showBanner('EN ROUTE POUR BIGCORP ! ➜', 2.2)
    if (!state.seen.has('tuto')) {
      state.seen.add('tuto')
      window.setTimeout(() => { if (hero) addEffect('text', hero.x + 150, hero.y - 210, isTouch ? 'Joystick à gauche · Carnet, Stylos, Saut à droite' : 'J : carnet · K : stylos · Espace : saut') }, 2300)
    }
    last = performance.now()
  }

  function startStory() {
    hideScreens()
    state.score = 0
    state.seen = new Set()
    resetRun()
    setMusic('family')
    runDialog('prologue', startStreet)
  }

  function togglePause() {
    if (state.mode === 'play') { state.mode = 'pause'; ui.pause.hidden = false; keysReset(); setVolume() } else if (state.mode === 'pause') { state.mode = 'play'; ui.pause.hidden = true; last = performance.now(); setVolume() }
  }

  function gameOver() {
    if (state.mode !== 'play') return
    state.mode = 'over'
    ui.pad.hidden = true
    jingle([67, 66, 65, 64, 60])
    $('over-score').textContent = state.score
    $('over-text').textContent = fill(state.checkpoint === 'boss'
      ? 'Monsieur RH a eu le dernier mot… pour cette fois. Grâce et les enfants croient en vous, {nom} !'
      : 'Les employés du RH ont eu raison de {nom}… Relevez-vous, la famille compte sur vous !')
    $('btn-retry').textContent = state.checkpoint === 'boss' ? 'Réessayer contre Monsieur RH' : 'Réessayer la rue'
    ui.over.hidden = false
  }

  function retry() {
    hideScreens()
    const score = state.score
    if (state.checkpoint === 'boss') { resetRun(); state.score = score; startBoss(false) } else { startStreet(); state.score = score; updateHud() }
  }

  function showEnd() {
    state.mode = 'end'
    ui.hud.hidden = true
    ui.pad.hidden = true
    $('end-title').textContent = fill('Bravo, {nom} !')
    $('end-text').textContent = fill('{nom} a tenu tête à Monsieur RH… et décroché un poste encore meilleur grâce à un CV soigné. À votre tour : créez le vôtre !')
    $('end-score').textContent = state.score
    $('btn-douzcv').href = DOUZCV_URL
    ui.end.hidden = false
  }

  // ─── Logo puis saisie du nom ─────────────────────────────────────────────
  let logoReady = false
  Promise.all([...loading, new Promise((resolve) => window.setTimeout(resolve, 4300))]).then(() => {
    measureStreet()
    logoReady = true
  })
  ui.logo.classList.add('is-shaking')

  // Musique d'ambiance dès l'écran titre (les navigateurs attendent parfois un premier geste).
  startTitleMusic()
  TITLE_EVENTS.forEach((type) => window.addEventListener(type, startTitleMusic, true))

  function leaveLogo() {
    if (state.mode !== 'logo' || !logoReady) return
    sound('stamp')
    enterFullscreen()
    startStory()
  }
  ui.logo.addEventListener('click', leaveLogo)

  // Téléphone : plein écran et paysage dès le premier appui (si le navigateur le permet).
  // Dans l'application installée (écran d'accueil), on bascule aussi en paysage, même sans plein écran.
  function lockLandscape() {
    try { return Promise.resolve(window.screen.orientation?.lock?.('landscape')).catch(() => {}) } catch { return Promise.resolve() }
  }
  function enterFullscreen() {
    if (!isTouch) return
    const root = document.documentElement
    const request = root.requestFullscreen || root.webkitRequestFullscreen
    if (!request || document.fullscreenElement) { lockLandscape(); return }
    Promise.resolve(request.call(root, { navigationUI: 'hide' }))
      .then(lockLandscape)
      .catch(lockLandscape)
  }

  $('btn-resume').addEventListener('click', togglePause)
  $('btn-pause').addEventListener('click', togglePause)
  $('btn-quit').addEventListener('click', startStory)
  $('btn-retry').addEventListener('click', retry)
  $('btn-restart').addEventListener('click', startStory)
  $('btn-replay').addEventListener('click', startStory)
  function setVolume() { if (music.out) music.out.gain.value = muted ? 0 : state.mode === 'pause' ? 0.12 : 0.5 }
  function toggleSound() {
    muted = !muted
    const button = $('btn-sound')
    button.textContent = muted ? '🔇' : '🔊'
    button.setAttribute('aria-label', muted ? 'Activer le son' : 'Couper le son')
    setVolume()
  }
  $('btn-sound').addEventListener('click', toggleSound)

  // Outils de test (console) : avancer la partie pas à pas, sauter aux étapes.
  window.__jeu = {
    state, keys, step, startStory, startStreet, startBoss, runDialog, advanceDialog, endDialog, tickDialog, street, WAVES, vn, music, setMusic, joystick,
    get hero() { return hero }, get enemies() { return enemies }, get boss() { return boss }, get foeShots() { return foeShots },
  }

  requestAnimationFrame(frame)
})()
