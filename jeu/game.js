/*
 * « Licencié par SMS » — jeu de bagarre comique en 2D (HTML, CSS, JS, sans dépendance).
 *
 * Déroulé (voir SCENARIO.md) : 7 actes, 5 niveaux, une horloge qui court jusqu'à 15 h.
 * Le SMS (dialogues) → la rue (4 vagues) → le hall (Roger en mini-boss) → l'open space (3 pages du projet
 * Baobab à ramasser) → le piège de l'ascenseur et la pluie (dialogues) → le parking (consultants, alliés,
 * course à l'ascenseur) → la salle du conseil (Monsieur RH en 3 phases) → dénouement et scène après le générique.
 * Les images sont dans assets/ (voir PROMPTS.md ; planches découpées par planches/decouper.py).
 */
(() => {
  'use strict'

  // ─── Réglages ────────────────────────────────────────────────────────────
  const W = 960
  const H = 540
  // Dans le site : retour aux modèles ; joué à part (serveur du jeu) : le site en ligne.
  const DOUZCV_URL = location.port === '5180' ? 'https://generateur-cv-delta-coral.vercel.app/' : '/modeles'

  const HERO = { speed: 250, maxHp: 100, pens: 36, invulnerable: 1.1 }
  const HIT_PCT = 5 // un coup « de base » (damage: 1) enlève 5 % de vie
  const JUMP_SPEED = 640 // vitesse verticale au départ du saut
  const GRAVITY = 1900
  const AIRBORNE = 46 // au-dessus de cette hauteur, Léon passe au-dessus des attaques
  const RUN_AFTER = 0.55 // secondes de marche continue avant de courir
  // Bande de sol où marchent les personnages, selon le décor.
  const GROUNDS = { street: [440, 528], lobby: [412, 530], office: [405, 530], parking: [405, 530], boardroom: [415, 530] }
  // Hauteur à l'écran (au premier plan) de chaque personnage, mesurée sur sa pose de référence.
  const SIZES = {
    hero: ['hero-idle', 176], intern: ['intern-walk-1', 160], accountant: ['accountant-walk-1', 164], guard: ['guard-walk-1', 194], rh: ['rh-idle', 236],
    consultant: ['consultant-walk-1', 172], consultante: ['consultante-walk-1', 168], roger: ['guard-walk-1', 228]
  }
  // Poses venues d'une autre planche, dessinées plus petites : on les remet à la taille du personnage.
  const POSE_SCALE = { 'rh-phone-final': 1.33, 'rh-stamp-rage': 1.3 }

  const ENEMY_TYPES = {
    intern: { hp: 2, speed: 125, score: 100, ranged: true, damage: 1 },
    accountant: { hp: 3, speed: 108, score: 150, ranged: false, damage: 1 },
    guard: { hp: 6, speed: 150, score: 300, ranged: false, damage: 2, charge: true },
    // Les consultants lancent des rapports qui ralentissent Léon.
    consultant: { hp: 3, speed: 118, score: 200, ranged: true, shot: 'report', damage: 1 },
    consultante: { hp: 3, speed: 126, score: 200, ranged: true, shot: 'report', damage: 1 },
    // Roger, mini-boss du hall : les images du vigile, en plus grand, plus de vie, des charges plus fréquentes.
    roger: { hp: 32, speed: 165, score: 1500, ranged: false, damage: 2, charge: true, sprite: 'guard', boss: 'ROGER, LE VIGILE' }
  }
  const WAVES = [
    { x: 430, label: 'Vague 1', dialog: 'wave1', foes: ['intern', 'intern', 'intern'] },
    { x: 1160, label: 'Vague 2', dialog: 'wave2', foes: ['intern', 'accountant', 'intern', 'accountant'] },
    { x: 1900, label: 'Vague 3', dialog: 'wave3', foes: ['accountant', 'accountant', 'guard', 'intern'] },
    { x: 2620, label: 'Vague 4', dialog: 'wave4', foes: ['guard', 'intern', 'accountant', 'guard', 'intern'] }
  ]
  const STREET_CLOCK = '8 h 10'
  // Niveaux à un seul écran, après la rue. waveDialogs : dialogue avant la vague du même rang.
  // outro : dialogue(s) joués à la fin, puis on passe à next.
  const LEVELS = {
    lobby: {
      bg: 'bg-lobby', clock: '10 h 30', title: 'Le hall', intro: 'hall', next: 'office', outro: ['hall-end'],
      waves: [['intern', 'accountant', 'intern', 'accountant'], ['roger']], waveDialogs: [null, 'roger']
    },
    office: {
      bg: 'bg-office', clock: '12 h 15', title: 'L’open space', intro: 'office', next: 'parking', outro: ['elevator', 'rain'], pages: true,
      waves: [['intern', 'accountant', 'intern'], ['accountant', 'guard', 'intern', 'intern'], ['guard', 'accountant', 'intern', 'guard', 'accountant']]
    },
    parking: {
      bg: 'bg-parking', clock: '13 h 50', title: 'Le parking', intro: 'parking', next: 'boardroom', outro: ['parking-end'], allies: true, race: true,
      waves: [['consultant', 'consultante', 'consultant'], ['consultante', 'guard', 'consultant', 'consultante'], ['consultant', 'consultante', 'guard', 'consultant']],
      waveDialogs: [null, null, 'roger-help']
    },
    boardroom: { bg: 'bg-boardroom', clock: '14 h 58', title: 'La salle du conseil', intro: 'boss', boss: true }
  }
  const ELEVATOR_X = 820 // portes de l'ascenseur de service, dans le parking

  // ─── Images ──────────────────────────────────────────────────────────────
  const PNG = [
    'hero-idle', 'hero-walk-1', 'hero-walk-2', 'hero-run', 'hero-throw-notebook', 'hero-throw-pens', 'hero-hurt', 'hero-angry',
    'hero-phone', 'hero-jump', 'hero-victory', 'hero-tired',
    'intern-walk-1', 'intern-walk-2', 'intern-attack', 'intern-dizzy', 'accountant-walk-1', 'accountant-walk-2', 'accountant-attack',
    'accountant-dizzy', 'guard-walk-1', 'guard-walk-2', 'guard-attack', 'guard-dizzy',
    'rh-idle', 'rh-sms', 'rh-throw-letters', 'rh-throw-stamp', 'rh-hurt', 'rh-angry', 'rh-defeated', 'rh-surrender',
    'notebook', 'notebook-red', 'pen', 'pen-red', 'coffee-cup', 'letter', 'stamp', 'coffee', 'notebooks-pack', 'pen-case', 'star', 'heart',
    // Version longue (planches 7 à 11)
    'ceo-idle', 'ceo-arms', 'ceo-surprised', 'ceo-phone', 'ceo-point', 'ceo-clap',
    'consultant-walk-1', 'consultant-walk-2', 'consultant-attack', 'consultant-dizzy', 'consultante-walk-1', 'consultante-walk-2', 'consultante-attack', 'consultante-dizzy',
    'ngo-umbrella', 'ngo-usb', 'intern-wet', 'guard-keys', 'hero-sit-rain', 'hero-drawing', 'hero-proof', 'hero-donuts',
    'rh-usb', 'rh-shredder', 'rh-present', 'rh-stamp-rage', 'rh-phone-final', 'rh-pajamas',
    'page-baobab', 'usb-key', 'drawing', 'badge', 'report', 'stamp-floor', 'umbrella', 'donuts-bag',
    // Mouvements (planches 14 à 21) : marche en 6 temps, coups de Léon en 3 temps, touché / renversé
    ...['hero', 'intern', 'accountant', 'guard', 'consultant', 'consultante', 'rh'].flatMap(w => [1, 2, 3, 4, 5, 6].map(i => `${w}-step-${i}`)),
    'hero-run-1', 'hero-run-2',
    ...['jab', 'cross', 'hook', 'uppercut', 'frontkick', 'lowkick', 'roundhouse', 'flykick'].flatMap(c => [1, 2, 3].map(i => `hero-${c}-${i}`)),
    ...['intern', 'accountant', 'guard', 'consultant', 'consultante'].flatMap(w => [`${w}-hit`, `${w}-down`]),
    'rh-kicked', 'rh-charge',
    // Effets pixelfx (planches d'animation rendues par pixelfx, voir FX_SHEETS)
    'fx/hit-spark', 'fx/crit-hit', 'fx/pow-paf', 'fx/pow-bam'
  ]
  // [images, largeur, hauteur, pivot x, pivot y, colonnes, échelle, décalage du point d'impact au-dessus du pivot] — 30 images/s
  const FX_SHEETS = {
    'hit-spark': [16, 136, 80, 44, 64, 4, 2.2, 40], 'crit-hit': [28, 216, 136, 84, 106, 5, 1.8, 40],
    'pow-paf': [33, 184, 144, 92, 72, 6, 1.3, 0], 'pow-bam': [33, 184, 144, 92, 72, 6, 1.3, 0]
  }
  const JPG = [
    'bg-home', 'bg-street', 'bg-lobby', 'scene-morning', 'scene-sms', 'scene-angry', 'scene-ending', 'portrait-grace', 'portrait-maelle', 'portrait-junior',
    'bg-office', 'bg-parking', 'bg-boardroom', 'bg-home-night', 'scene-kevin-sms', 'scene-elevator', 'scene-rain', 'scene-boardroom', 'scene-postcredit'
  ]
  const images = {}
  const anchors = {} // position horizontale des pieds (0 à 1) de chaque pose, pour que le corps ne saute pas
  const loading = [...PNG.map((n) => [n, 'png']), ...JPG.map((n) => [n, 'jpg'])].map(([name, ext]) => new Promise((resolve) => {
    const img = new Image()
    img.onload = () => { if (ext === 'png') anchors[name] = feetAnchor(img); resolve() }
    img.onerror = resolve
    img.src = `assets/${name}.webp` // WebP : environ 3,5 fois plus léger que les PNG/JPG d’origine (gardés comme sources)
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
    life: $('hud-life'), lifeFill: $('hud-life-fill'), lifeText: $('hud-life-text'), pens: $('hud-pens'), stage: $('hud-stage'), score: $('hud-score'), heroName: $('hud-name'),
    bossBar: $('boss-bar'), bossLife: $('boss-life'), bossName: document.querySelector('#boss-bar span'), pad: $('pad')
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
        stamp: [120, 40, 0.3, 'sawtooth', 0.2], buzz: [95, 90, 0.18, 'sawtooth', 0.07], jump: [300, 720, 0.16, 'square', 0.07], land: [140, 70, 0.08, 'triangle', 0.1],
        thunder: [70, 28, 1.3, 'sawtooth', 0.22], page: [660, 1320, 0.35, 'triangle', 0.13], alarm: [880, 840, 0.14, 'square', 0.06], shred: [210, 110, 0.7, 'sawtooth', 0.1]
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
    if (music.track === 'title' && audio) audio.resume().catch(() => { })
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
    hero: {
      name: () => playerName, side: 'hero', faces: 'right',
      sprite: { idle: 'hero-idle', angry: 'hero-angry', phone: 'hero-phone', victory: 'hero-victory', hurt: 'hero-hurt', tired: 'hero-tired', walk: 'hero-walk-1', sit: 'hero-sit-rain', drawing: 'hero-drawing', proof: 'hero-proof', donuts: 'hero-donuts' }
    },
    grace: { name: () => 'Grâce', side: 'family', photo: 'portrait-grace' },
    maelle: { name: () => 'Maëlle', side: 'family', photo: 'portrait-maelle' },
    junior: { name: () => 'Junior', side: 'family', photo: 'portrait-junior' },
    rh: {
      name: () => 'Monsieur RH', side: 'foe', faces: 'left',
      sprite: { idle: 'rh-idle', sms: 'rh-sms', angry: 'rh-angry', hurt: 'rh-hurt', surrender: 'rh-surrender', defeated: 'rh-defeated', usb: 'rh-usb', shredder: 'rh-shredder', present: 'rh-present', rage: 'rh-stamp-rage', phone: 'rh-phone-final', pajamas: 'rh-pajamas' }
    },
    intern: { name: () => 'Kévin, le stagiaire', side: 'foe', sprite: { idle: 'intern-walk-1', attack: 'intern-attack', dizzy: 'intern-dizzy' }, faces: 'left' },
    accountant: { name: () => 'Mme Ngo, la comptable', side: 'foe', sprite: { idle: 'accountant-walk-1', attack: 'accountant-attack', dizzy: 'accountant-dizzy' }, faces: 'left' },
    guard: { name: () => 'Roger, le vigile', side: 'foe', sprite: { idle: 'guard-walk-1', attack: 'guard-attack', dizzy: 'guard-dizzy' }, faces: 'left' },
    // Les mêmes, une fois passés du côté de Léon (acte 5).
    kevin: { name: () => 'Kévin', side: 'ally', sprite: { idle: 'intern-walk-1', wet: 'intern-wet' }, faces: 'left' },
    ngo: { name: () => 'Mme Ngo', side: 'ally', sprite: { idle: 'accountant-walk-1', umbrella: 'ngo-umbrella', usb: 'ngo-usb' }, faces: 'left' },
    roger: { name: () => 'Roger', side: 'ally', sprite: { idle: 'guard-walk-1', keys: 'guard-keys', dizzy: 'guard-dizzy' }, faces: 'left' },
    ceo: {
      name: () => 'Mme Ekambi, la Directrice', side: 'ceo', faces: 'left',
      sprite: { idle: 'ceo-idle', arms: 'ceo-arms', surprised: 'ceo-surprised', phone: 'ceo-phone', point: 'ceo-point', clap: 'ceo-clap' }
    },
    consultant: { name: () => 'Un consultant', side: 'foe', sprite: { idle: 'consultant-walk-1', attack: 'consultant-attack' }, faces: 'left' },
    consultante: { name: () => 'Une consultante', side: 'foe', sprite: { idle: 'consultante-walk-1', attack: 'consultante-attack' }, faces: 'left' }
  }

  // En plus : clock (heure affichée en haut à gauche), rain (pluie, jusqu'à rain: false), flash (éclair),
  // item (objet montré au centre), smsFrom / smsTime (expéditeur et heure sur le téléphone).
  const SCRIPTS = {
    // ── ACTE 1 : le SMS ──
    prologue: [
      { music: 'family', cine: 'scene-morning', clock: '6 h 45', speak: 'narrator', text: 'Douala, 6 h 45. Comme chaque matin, {nomComplet} prend le petit-déjeuner avec Grâce, sa femme, et leurs deux enfants, Maëlle et Junior.' },
      { bg: 'bg-home', left: 'hero:idle', right: 'grace', speak: 'right', text: 'Mange avant que la bouillie refroidisse, chéri ! C’est aujourd’hui, ta grande présentation ?' },
      { left: 'hero:victory', speak: 'left', text: 'À 15 h, devant la Directrice en personne. Le projet Baobab, Grâce. Deux ans de soirées. Si elle dit oui, l’usine de Bonabéri ne ferme pas.' },
      { speak: 'right', text: 'Deux cents familles qui gardent leur travail… Et le loyer de vendredi enfin payé à l’heure.' },
      { right: 'maelle', speak: 'right', text: 'Papa, papa ! Ce soir tu m’achètes le cartable avec les étoiles ? Tu avais promis !' },
      { speak: 'left', text: 'Promis, ma princesse. Ce soir, on fête ça en famille !' },
      { right: 'junior', speak: 'right', text: 'Et moi je veux des beignets ! BEAUCOUP de beignets !' },
      { right: 'maelle', speak: 'right', item: 'drawing', text: 'Attends, papa ! Je t’ai fait un dessin pour te porter chance. C’est toi, en super-héros.' },
      { left: 'hero:drawing', speak: 'left', text: 'Il va dans ma poche, juste contre mon cœur. Avec lui, rien ne peut m’arriver.' },
      { music: 'tension', cine: 'scene-sms', clock: '6 h 47', speak: 'narrator', sfx: 'buzz', shake: true, text: 'Bzzz… Bzzz… Le téléphone de {nom} vibre sur la table. Un SMS de Monsieur RH.', sms: 'Bonjour M. Atangana. Suite à la réorganisation, votre contrat prend fin ce jour. Merci de ne plus vous présenter au bureau. Cordialement, Monsieur RH 🙂' },
      { music: 'sad', bg: 'bg-home', left: 'hero:phone', right: 'grace', speak: 'left', text: '… Licencié. Par SMS. Avec un smiley.' },
      { speak: 'right', text: 'Quoi ?! Le jour de ta présentation ? Ils n’ont même pas eu le courage de te le dire en face ?' },
      { left: 'hero:tired', speak: 'left', text: 'Huit ans, Grâce. J’ai manqué des anniversaires, des kermesses… pour cette entreprise.' },
      { right: 'junior', speak: 'right', text: '(tout bas) Ça veut dire… pas de beignets ?' },
      { music: 'tension', cine: 'scene-kevin-sms', clock: '6 h 58', speak: 'narrator', sfx: 'buzz', shake: true, text: 'Bzzz… Le téléphone vibre encore. Cette fois, c’est Kévin, le stagiaire.', smsFrom: 'Kévin (stagiaire)', smsTime: '6:58', sms: 'M. Atangana… je ne devrais pas vous le dire. Le RH a pris la clé USB sur votre bureau. À 15 h, il présente VOTRE projet Baobab à la Directrice. Il va dire que c’est le sien. Désolé.' },
      { music: 'determined', bg: 'bg-home', left: 'hero:angry', right: 'grace', speak: 'left', shake: true, flash: true, sfx: 'thunder', text: 'Il ne m’a pas seulement licencié. Il m’a VOLÉ.' },
      { speak: 'right', text: 'Alors ce n’est plus une question de travail, {nom}. C’est une question de justice.' },
      { clock: '7 h 00', speak: 'left', text: 'Il est 7 h. La présentation est à 15 h. J’ai huit heures pour prouver que Baobab est à moi.' },
      { speak: 'right', text: 'Prends ton sac, il est plein de carnets et de stylos. Et reviens avec la tête haute.' },
      { right: 'maelle', speak: 'right', text: 'Vas-y papa ! Tu es le plus fort !' },
      { cine: 'scene-angry', speak: 'narrator', text: '{nom} claque la porte. Huit heures. Une ville entière à traverser. Et un voleur en cravate au bout du chemin…' },
      { music: 'villain', bg: 'bg-lobby', left: 'rh:usb', right: null, speak: 'left', item: 'usb-key', text: '(il fait tourner la clé USB entre ses doigts) Baobab… Quel joli nom. Ce soir, on dira « le projet de Monsieur RH ». Et demain, « Monsieur le Directeur adjoint ».' },
      { left: 'rh:sms', right: 'intern:idle', speak: 'left', text: 'Allô, l’accueil ? Atangana va venir. Il ne doit PAS atteindre la salle du conseil avant 15 h. Envoyez tout le monde. Une prime pour celui qui l’arrête !' },
      { speak: 'right', text: '(tout bas) Une prime… pour arrêter le seul qui me disait bonjour le matin…' },
      { left: 'rh:angry', speak: 'left', shake: true, text: 'Tu disais quelque chose, le stagiaire ? Au travail ! Tu veux garder ton stage, oui ou non ?' }
    ],

    // ── ACTE 2 : la rue ──
    wave1: [
      { left: 'hero:angry', right: 'intern:idle', speak: 'right', text: 'Désolé, Monsieur Atangana… Si je vous laisse passer, je perds mon stage. Et mon café gratuit.' },
      { speak: 'left', text: 'Je ne t’en veux pas, Kévin. (tout bas) Merci pour le message de ce matin. Mais écarte-toi : un carnet, ça vole vite !' }
    ],
    wave2: [
      { left: 'hero:idle', right: 'accountant:idle', speak: 'right', text: '{nom} ! Le RH m’a promis une prime si je vous arrête. Rien de personnel, c’est la comptabilité.' },
      { speak: 'left', text: 'Une prime promise par l’homme qui licencie par SMS ? Vérifiez bien vos comptes, madame Ngo.' },
      { right: 'accountant:attack', speak: 'right', text: 'Mes comptes sont toujours justes ! En position, tout le monde !' }
    ],
    wave3: [
      { left: 'hero:angry', right: 'guard:idle', speak: 'narrator', text: 'Dans les rangs, on chuchote : « Il paraît que le RH lui a volé son projet… C’est vrai, ça ? » — « Tais-toi et lance ton classeur ! »' },
      { speak: 'left', text: 'Vous le savez tous, au fond. Mais je passerai quand même.' }
    ],
    wave4: [
      { left: 'hero:idle', right: 'accountant:idle', speak: 'right', text: 'Cette fois, on est tous là, {nom}. Rentrez chez vous, c’est fini.' },
      { left: 'hero:angry', speak: 'left', text: 'Ma famille compte sur moi. Et deux cents familles de Bonabéri aussi. Je ne recule plus !' }
    ],
    'street-end': [
      { music: 'villain', clock: '10 h 25', speak: 'narrator', text: 'Devant BigCorp, l’écran géant de la façade s’allume : « 15 h : présentation du projet Baobab, par Monsieur RH ».' },
      { left: 'hero:angry', speak: 'left', shake: true, text: '« Par Monsieur RH »… Il a déjà mis son nom sur l’affiche.' }
    ],

    // ── ACTE 3 : le hall ──
    hall: [
      { music: 'tension', bg: 'bg-lobby', clock: '10 h 30', speak: 'narrator', sfx: 'alarm', text: 'BigCorp, 10 h 30. Le portique de sécurité clignote en rouge. Derrière lui, tout l’accueil attend {nom}.' },
      { left: 'hero:angry', speak: 'left', text: 'Les ascenseurs sont juste là. Je n’ai jamais trouvé ce hall aussi long.' }
    ],
    roger: [
      { left: 'hero:idle', right: 'guard:idle', speak: 'right', text: 'Halte ! Personne n’entre sans badge. Et le tien est désactivé depuis 6 h 47 ce matin.' },
      { left: 'hero:angry', speak: 'left', text: 'Six heures quarante-sept. Il m’a licencié avant même que je boive mon café, Roger.' },
      { right: 'guard:attack', speak: 'right', shake: true, sfx: 'stamp', text: 'Le règlement, c’est le règlement ! CHAAARGE !' }
    ],
    'hall-end': [
      { music: 'sad', left: 'hero:idle', right: 'roger:dizzy', speak: 'right', text: '(assis par terre) Huit ans que tu m’apportes un beignet le vendredi… Va. Je ne t’ai jamais vu.' },
      { right: 'roger:keys', speak: 'right', item: 'badge', text: 'Prends ce badge visiteur. Il ouvre les étages jusqu’au 3e. Pas plus haut.' },
      { music: 'determined', speak: 'left', text: 'Merci, Roger. Garde-moi une place à la pause café.' }
    ],

    // ── ACTE 4 : l'open space ──
    office: [
      { music: 'tension', bg: 'bg-office', clock: '12 h 15', left: 'hero:idle', speak: 'narrator', text: '3e étage, 12 h 15. L’open space où {nom} a passé huit ans. Son bureau est déjà vide.' },
      { right: 'kevin:idle', speak: 'right', text: '(caché derrière la photocopieuse) Psst ! Monsieur Atangana ! Ce matin, le RH a vidé votre bureau et jeté vos brouillons de Baobab. Il en reste trois pages dans l’étage !' },
      { left: 'hero:angry', speak: 'left', text: 'Des pages avec mes notes écrites à la main… La preuve !' },
      { speak: 'right', text: 'Et la salle du conseil est au 12e. Votre badge visiteur ne monte pas jusque-là.' },
      { speak: 'narrator', item: 'page-baobab', text: 'Trouvez les 3 pages du projet Baobab : une après chaque vague.' }
    ],
    page1: [{ left: 'hero:proof', right: null, speak: 'left', sfx: 'page', item: 'page-baobab', text: '« Page 1 : le schéma de l’usine. Je l’ai dessiné sur la table de la cuisine, Junior sur les genoux. »' }],
    page2: [{ left: 'hero:proof', right: null, speak: 'left', sfx: 'page', item: 'page-baobab', text: '« Page 7 : le budget. Mme Ngo m’avait aidé à vérifier les chiffres… »' }],
    page3: [
      { left: 'hero:proof', right: null, speak: 'left', sfx: 'page', item: 'page-baobab', text: '« Page 12 : ma signature, et la date. Deux ans déjà. »' },
      { left: 'hero:victory', speak: 'left', text: 'Les trois pages. La preuve. Je prends l’ascenseur, et tant pis pour le badge !' }
    ],
    elevator: [
      { music: 'villain', cine: 'scene-elevator', clock: '13 h 05', speak: 'narrator', sfx: 'stamp', shake: true, text: 'Ding. Les portes de l’ascenseur s’ouvrent… sur Monsieur RH. Et six vigiles.' },
      { bg: 'bg-office', left: 'hero:proof', right: 'rh:idle', speak: 'right', text: 'Merci, Atangana. (il lui arrache les pages) C’est gentil de les avoir rassemblées pour moi.' },
      { left: 'hero:angry', speak: 'left', text: 'Rendez-moi ça. Tout de suite.' },
      { right: 'rh:shredder', speak: 'right', sfx: 'shred', shake: true, text: '(il glisse les pages dans le broyeur) Oups. Réorganisation.' },
      { left: 'hero:hurt', speak: 'left', shake: true, flash: true, sfx: 'thunder', text: 'NON !' },
      { right: 'rh:idle', speak: 'right', text: 'Sortez-le. Et cette fois, qu’il reste dehors.' }
    ],

    // ── ACTE 5 : tout est perdu, puis le retournement ──
    rain: [
      { music: 'sad', cine: 'scene-rain', rain: true, clock: '13 h 20', speak: 'narrator', flash: true, sfx: 'thunder', text: 'Jeté dehors. Plus de badge, plus de preuves, plus d’espoir. La pluie de Douala tombe d’un coup, comme toujours.' },
      { bg: 'bg-street', left: 'hero:sit', right: null, speak: 'left', text: 'Peut-être qu’il a raison… Peut-être que je ne suis qu’une ligne dans un tableau.' },
      { speak: 'narrator', sfx: 'buzz', text: 'Le téléphone vibre. 3 % de batterie. Un message vocal de Grâce.' },
      { right: 'grace', speak: 'right', text: '{nom}… Je sais que tu ne répondras pas, tu es en train de te battre. Je voulais juste te dire : quoi qu’il arrive aujourd’hui, ce soir, tu rentres chez toi la tête haute. On t’attend.' },
      { right: 'maelle', speak: 'right', text: 'Papa ! La maîtresse a demandé qui est notre héros. J’ai dit : mon papa !' },
      { left: 'hero:drawing', right: null, speak: 'narrator', item: 'drawing', text: '{nom} sort le dessin de sa poche, un peu mouillé. Un super-héros en costume bleu, avec une cravate rouge.' },
      { music: 'determined', left: 'hero:idle', speak: 'left', text: '… Un héros ne reste pas assis sous la pluie.' },
      { right: 'ngo:umbrella', speak: 'right', text: 'Vous allez attraper froid, {nom}.' },
      { speak: 'left', text: 'Madame Ngo ? Vous venez finir le travail ?' },
      { speak: 'right', text: 'Je viens réparer une erreur. J’ai fouillé les sauvegardes de la comptabilité. Vos notes de frais pour Baobab, vos courriels, deux ans de dates… Tout est là.' },
      { right: 'ngo:usb', speak: 'right', item: 'usb-key', text: 'Je vous l’avais dit : mes comptes sont toujours justes. Et dans ces comptes-là, Baobab porte votre nom.' },
      { right: 'kevin:wet', speak: 'right', text: '(arrive en courant, trempé) Et moi, j’ai filmé le RH en train de broyer vos pages ! Avec mon téléphone ! En 4K !' },
      { right: 'roger:keys', speak: 'right', text: '(sort de l’ombre, des clés à la main) Le parking souterrain. L’ascenseur de service monte jusqu’au 12e. Je n’ai rien vu, comme d’habitude.' },
      { left: 'hero:tired', speak: 'left', text: 'Vous… Vous faites ça pour moi ?' },
      { right: 'ngo:umbrella', speak: 'right', text: 'Pour vous. Et pour nous. Qui sera le prochain à recevoir un SMS ?' },
      { rain: false, clock: '13 h 40', left: 'hero:angry', speak: 'left', shake: true, text: 'Alors on y va ensemble. Il est 13 h 40. Il nous reste une heure vingt.' }
    ],

    // ── ACTE 6 : le parking ──
    parking: [
      { music: 'tension', bg: 'bg-parking', clock: '13 h 50', left: 'hero:angry', speak: 'narrator', text: 'Parking souterrain, 13 h 50. Les néons grésillent. Au fond, l’ascenseur de service. Et entre les deux…' },
      { right: 'consultant:idle', speak: 'right', text: 'Bonjour. Nous avons été mandatés par Monsieur RH pour « optimiser » votre présence dans ce bâtiment.' },
      { speak: 'left', text: 'Moi aussi, j’ai une proposition d’optimisation. Elle tient dans un carnet à spirale.' },
      { right: 'consultante:idle', speak: 'right', text: 'Selon notre analyse, vos chances de succès sont de 3 %.' },
      { speak: 'left', text: 'Comme ma batterie. Et pourtant, je suis toujours là.' },
      { right: 'kevin:idle', speak: 'right', text: 'On est derrière les piliers ! Mme Ngo a des cafés, moi des carnets. Attention : leurs rapports vous ralentissent !' }
    ],
    'roger-help': [
      { right: 'roger:keys', speak: 'right', text: 'J’en retiens une partie à la barrière ! Fonce, {nom} !' }
    ],
    'parking-end': [
      { music: 'determined', clock: '14 h 52', left: 'hero:angry', right: 'kevin:wet', speak: 'right', text: 'Douzième étage. Monsieur Atangana… mettez-lui la honte.' },
      { speak: 'left', text: 'Pour Bonabéri. Pour vous tous.' },
      { speak: 'narrator', sfx: 'stamp', text: 'Les portes se referment. 14 h 52. Huit minutes.' }
    ],

    // ── ACTE 7 : la salle du conseil ──
    boss: [
      { music: 'villain', cine: 'scene-boardroom', clock: '14 h 58', speak: 'narrator', shake: true, text: '12e étage, 14 h 58. Monsieur RH a commencé sans attendre 15 h. {nom} pousse la double porte : toute la salle se retourne.' },
      { bg: 'bg-boardroom', left: 'hero:angry', right: 'rh:present', speak: 'right', text: '… et c’est ainsi que MON projet Baobab sauvera l’usine de Bon…' },
      { left: 'hero:proof', speak: 'left', text: '… de Bonabéri. Je connais la suite, monsieur : c’est moi qui l’ai écrite.' },
      { right: 'ceo:surprised', speak: 'right', text: 'Monsieur Atangana ? On m’a dit que vous aviez démissionné ce matin.' },
      { left: 'hero:angry', speak: 'left', text: 'On vous a menti, madame. On m’a licencié par SMS. Pour me voler ce projet.' },
      { right: 'rh:angry', speak: 'right', shake: true, text: 'C’est absurde ! Sécurité ! … Sécurité ? … Roger ?!' },
      { speak: 'narrator', text: 'Depuis le couloir, la voix de Roger : « En pause café ! »' },
      { music: 'boss', right: 'rh:rage', speak: 'right', shake: true, flash: true, sfx: 'thunder', text: 'Très bien. Je vais régler ça MOI-MÊME !' }
    ],

    // ── Après le combat et dénouement ──
    ending: [
      { music: 'tension', bg: 'bg-boardroom', left: 'hero:victory', right: 'rh:defeated', speak: 'right', text: '(assis par terre, des étoiles autour de la tête) C’est… c’est sa parole contre la mienne !' },
      { right: 'ngo:usb', speak: 'right', item: 'usb-key', text: 'Contre deux ans de courriels datés, monsieur.' },
      { right: 'kevin:idle', speak: 'right', text: 'Et une vidéo de vous en train de broyer ses pages. Je l’ai déjà envoyée à la Directrice.' },
      { right: 'ceo:phone', speak: 'right', text: '(elle regarde longuement son téléphone) Monsieur RH. J’ai quelque chose à vous dire.' },
      { right: 'rh:surrender', speak: 'right', text: 'Un… un SMS ?' },
      { right: 'ceo:point', speak: 'right', shake: true, sfx: 'stamp', text: 'Non. En face. Ça s’appelle le respect. Vous êtes renvoyé.' },
      { music: 'joy', cine: 'scene-ending', speak: 'narrator', text: 'Toute la salle applaudit. Les employés de l’étage se pressent à la porte.' },
      { bg: 'bg-boardroom', left: 'hero:idle', right: 'ceo:clap', speak: 'right', text: 'Monsieur Atangana, votre licenciement est annulé. Votre projet est le meilleur que j’aie vu depuis dix ans : je vous confie sa direction. Vos conditions ?' },
      { speak: 'left', text: 'Trois conditions. Un : plus jamais personne ne sera licencié par SMS dans cette entreprise.' },
      { right: 'ceo:arms', speak: 'right', text: 'Accordé.' },
      { speak: 'left', text: 'Deux : Kévin est embauché en CDI. Il a eu le courage que d’autres n’ont pas eu.' },
      { right: 'kevin:idle', speak: 'right', text: 'Un CDI ?! Mais… je n’ai même pas de vrai CV !' },
      { left: 'hero:victory', speak: 'left', text: 'On le fait ce soir sur DouzCV. Dix minutes, et tu auras le plus beau CV de Douala.' },
      { right: 'ceo:idle', speak: 'right', text: 'Et la troisième ?' },
      { left: 'hero:idle', speak: 'left', text: 'Je pars à 17 h. J’ai un cartable à acheter.' },
      { music: 'family', bg: 'bg-home-night', clock: '18 h 30', left: 'hero:donuts', right: null, speak: 'narrator', text: '18 h 30. Pour la première fois depuis huit ans, {nom} rentre avant le coucher du soleil.' },
      { right: 'grace', speak: 'right', text: 'Alors, ce combat ?' },
      { speak: 'left', text: 'Gagné. Et tu sais quoi ? Personne n’a reçu de SMS.' },
      { right: 'maelle', speak: 'right', text: 'Le cartable avec les étoiles !' },
      { speak: 'left', text: 'Deux cartables, ma princesse. Un pour l’école, un pour ranger tous tes dessins de super-héros.' },
      { right: 'junior', speak: 'right', text: 'Et les beignets ?!' },
      { speak: 'left', item: 'donuts-bag', text: 'Les beignets de tout l’étage. Kévin, Mme Ngo et Roger arrivent dans dix minutes.' }
    ],
    // Scène après le générique.
    postcredit: [
      { music: 'villain', cine: 'scene-postcredit', clock: '21 h 12', speak: 'narrator', text: 'Ce soir-là, quelque part à Douala…' },
      { speak: 'narrator', sfx: 'buzz', shake: true, text: 'Bzzz… Bzzz…', smsFrom: 'Le cabinet de conseil', smsTime: '21:12', sms: 'Bonjour Monsieur. Suite à votre renvoi de BigCorp, notre promesse d’embauche prend fin ce jour. Cordialement, le cabinet de conseil 🙂' },
      { right: 'rh:pajamas', speak: 'right', shake: true, text: 'PAR SMS ?!' },
      { speak: 'narrator', text: 'Il ouvre son ordinateur et tape lentement : « D… o… u… z… C… V ».' }
    ]
  }

  // ─── Moteur de dialogues ─────────────────────────────────────────────────
  const vn = { steps: [], index: 0, typing: false, shown: 0, text: '', timer: 0, onDone: null, left: null, right: null, overGame: false }
  const vnEls = { bg: $('vn-bg'), left: $('vn-left'), right: $('vn-right'), box: $('vn-box'), name: $('vn-name'), text: $('vn-text'), phone: $('phone'), bubble: $('phone-bubble') }
  // Ajouts à l'écran de dialogue : l'heure, l'objet montré, et la pluie (dessinée dans un canevas, devant les personnages).
  const vnClock = Object.assign(document.createElement('div'), { className: 'vn-clock', hidden: true })
  const vnItem = Object.assign(document.createElement('img'), { className: 'vn-item', alt: '', hidden: true })
  const weather = Object.assign(document.createElement('canvas'), { className: 'vn-weather', width: W, height: H, hidden: true })
  ui.vn.insertBefore(weather, vnEls.phone)
  ui.vn.insertBefore(vnItem, vnEls.phone)
  ui.vn.append(vnClock)
  const phoneFrom = ui.vn.querySelector('.phone-from')
  const phoneTime = ui.vn.querySelector('.phone-top span')
  const restartAnim = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls) }

  const drops = Array.from({ length: 170 }, () => ({ x: Math.random() * W, y: Math.random() * H, len: 14 + Math.random() * 18, speed: 700 + Math.random() * 450 }))
  function drawRain(dt) {
    const g = weather.getContext('2d')
    g.clearRect(0, 0, W, H)
    g.fillStyle = 'rgba(8, 16, 34, .34)'
    g.fillRect(0, 0, W, H)
    g.strokeStyle = 'rgba(205, 225, 255, .55)'
    g.lineWidth = 1.5
    g.beginPath()
    for (const d of drops) {
      d.y += d.speed * dt; d.x -= d.speed * 0.18 * dt
      if (d.y > H) { d.y = -d.len; d.x = Math.random() * (W + 120) }
      g.moveTo(d.x, d.y); g.lineTo(d.x - d.len * 0.18, d.y + d.len)
    }
    g.stroke()
  }

  function runDialog(id, onDone, { overGame = false } = {}) {
    Object.assign(vn, { steps: SCRIPTS[id], index: 0, onDone, left: null, right: null, overGame, rain: false })
    weather.hidden = true; vnClock.hidden = true; vnItem.hidden = true
    state.mode = 'dialog'
    keysReset()
    ui.vn.hidden = false
    ui.hud.hidden = true
    ui.pad.hidden = true
    vnEls.left.replaceChildren(); vnEls.right.replaceChildren()
    showStep()
  }

  function runDialogs(ids, onDone, options) {
    const [first, ...rest] = ids
    if (!first) { onDone(); return }
    runDialog(first, () => runDialogs(rest, onDone, options), options)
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
    if (step.sms) {
      vnEls.bubble.textContent = fill(step.sms)
      phoneFrom.textContent = step.smsFrom || 'Monsieur RH — BigCorp'
      phoneTime.textContent = step.smsTime || '6:47'
    }
    if ('rain' in step) { vn.rain = step.rain; weather.hidden = !vn.rain }
    if (step.flash) restartAnim(ui.vn, 'is-flash')
    if (step.clock) { vnClock.textContent = `⏱ ${step.clock}`; vnClock.hidden = false; restartAnim(vnClock, 'is-new') }
    vnItem.hidden = !step.item
    if (step.item) { vnItem.src = src(step.item); restartAnim(vnItem, 'is-new') }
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
    if (vn.rain) drawRain(dt)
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
    vn.rain = false
    const done = vn.onDone
    vn.onDone = null
    if (done) done()
  }

  ui.vn.addEventListener('click', (event) => { if (event.target.id !== 'vn-skip') advanceDialog() })
  $('vn-skip').addEventListener('click', endDialog)

  // ─── Commandes ───────────────────────────────────────────────────────────
  const keys = { up: false, down: false, left: false, right: false, notebook: false, pens: false, jump: false, punch: false, kick: false }
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', KeyZ: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left',
    ArrowRight: 'right', KeyD: 'right', KeyJ: 'notebook', KeyK: 'pens', ShiftLeft: 'pens', ShiftRight: 'pens', Space: 'jump', KeyL: 'jump', KeyU: 'punch', KeyI: 'kick'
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
    shake: 0, banner: null, run: 0, checkpoint: 'street', seen: new Set(), groundTop: GROUNDS.street[0], groundBottom: GROUNDS.street[1],
    clock: STREET_CLOCK, pages: 0, race: null, allyTimer: 0, allyTurn: false, nextWaveIn: 0, hintTime: 0
  }
  let hero = null
  let enemies = []
  let shots = []
  let foeShots = []
  let pickups = []
  let effects = []
  let boss = null
  let stamps = [] // tampons « LICENCIÉ » posés au sol par Monsieur RH (phases 2 et 3)

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
  const rand = (min, max) => min + Math.random() * (max - min)
  const depthScale = (y) => 0.86 + 0.14 * ((y - state.groundTop) / (state.groundBottom - state.groundTop))
  const screenX = (x) => x - state.camX

  const stage = (label) => { ui.stage.textContent = `⏱ ${state.clock} · ${label}` }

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
    if (state.scene !== 'street') { const bg = LEVELS[state.scene].bg; if (ready(bg)) ctx.drawImage(images[bg], 0, 0, W, H); return }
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
  // breathe : décalage de phase de la respiration (null = pas de respiration) ; squash : écrasement quand on est touché.
  function drawCharacter(name, family, x, y, facing, baseFacing, { alpha = 1, flash = false, groundY = y, breathe = null, squash = 0 } = {}) {
    if (!ready(name)) return
    const img = images[name]
    const [ref, height] = SIZES[family]
    const scale = (height / images[ref].naturalHeight) * depthScale(groundY) * (POSE_SCALE[name] || 1)
    const w = img.naturalWidth * scale
    const h = img.naturalHeight * scale
    const anchor = (anchors[name] ?? 0.5) * w
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(Math.round(x), Math.round(y))
    if (facing !== baseFacing) ctx.scale(-1, 1)
    const breath = breathe === null ? 0 : Math.sin(state.time * 3.2 + breathe) * 0.014
    ctx.scale(1 + squash, (1 - squash) * (1 + breath))
    if (flash) ctx.filter = 'brightness(2.2)'
    ctx.drawImage(img, -anchor, -h, w, h)
    ctx.restore()
  }

  function shadow(x, y, w) {
    ctx.fillStyle = 'rgba(0,0,0,.28)'
    ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.2, 0, 0, Math.PI * 2); ctx.fill()
  }

  function addSheet(name, x, y, facing = 1) { const [frames] = FX_SHEETS[name]; effects.push({ type: 'sheet', name, x, y, facing, life: frames / 30, age: 0 }) }
  function addEffect(type, x, y, text = '') { effects.push({ type, x, y, text, life: type === 'text' ? 0.9 : type === 'dust' ? 0.35 : 0.5, age: 0 }) }
  function showBanner(text, duration = 1.6, sub = '') { state.banner = { text: fill(text), sub: fill(sub), life: duration } }

  // ─── Le héros ────────────────────────────────────────────────────────────
  function newHero() {
    return { x: 120, y: 490, z: 0, vz: 0, hp: HERO.maxHp, pens: HERO.pens, facing: 1, cooldown: 0, pose: 'idle', poseTime: 0, hurt: 0, walk: 0, moving: false, runTime: 0, jumpHeld: false, slow: 0, hits: 0 }
  }

  // Coups de Léon (planches 15 et 15 bis : 3 images chacun : armer, frapper, revenir).
  // knock ≥ 50 renverse l'adversaire.
  const STRIKES = {
    jab: { reach: 85, damage: 1, knock: 20, time: 0.24, cool: 0.17 },
    cross: { reach: 88, damage: 1, knock: 26, time: 0.26, cool: 0.19 },
    hook: { reach: 80, damage: 1, knock: 34, time: 0.28, cool: 0.22 },
    uppercut: { reach: 80, damage: 2, knock: 60, time: 0.38, cool: 0.36 },
    frontkick: { reach: 105, damage: 1, knock: 36, time: 0.3, cool: 0.24 },
    lowkick: { reach: 100, damage: 1, knock: 24, time: 0.3, cool: 0.24 },
    roundhouse: { reach: 112, damage: 2, knock: 62, time: 0.42, cool: 0.4 },
    flykick: { reach: 110, damage: 2, knock: 60, time: 0.38, cool: 0.38 }
  }
  const PUNCHES = ['jab', 'cross', 'hook', 'uppercut']
  const KICKS = ['frontkick', 'lowkick', 'roundhouse']
  const walkFrame = (look, walk) => `${look}-step-${Math.floor(walk * 10) % 6 + 1}` // marche en 6 temps

  // Appuis rapides sur la même touche : enchaînement (poings : direct, cross, crochet, uppercut ; pieds : face, balayette,
  // circulaire). En l'air, n'importe quelle touche donne le coup de pied sauté.
  function melee(chain) {
    const same = hero.lastChain === chain && state.time - (hero.lastMelee ?? -9) < 0.7
    hero.combo = same ? (hero.combo + 1) % chain.length : 0
    hero.lastChain = chain
    hero.lastMelee = state.time
    const name = hero.z > 4 ? 'flykick' : chain[hero.combo]
    const { reach, damage, knock, time, cool } = STRIKES[name]
    const kick = knock >= 50
    Object.assign(hero, { pose: name, poseTime: time, poseDur: time, cooldown: cool })
    const inReach = (x, y, depth) => { const ahead = (x - hero.x) * hero.facing; return ahead > -10 && ahead < reach && Math.abs(y - hero.y) < depth }
    let landed = false
    for (const e of enemies) {
      if (e.state === 'dizzy' || e.state === 'flee' || !inReach(e.x, e.y, 32)) continue
      hitEnemy(e, damage, knock)
      landed = true
    }
    if (boss && !boss.defeated && inReach(boss.x, boss.y, 40)) { hitBoss(damage); if (kick) boss.kicked = 0.3; landed = true }
    // Parer : un coup renvoie les lettres, tampons, rapports et cafés qui arrivent à portée.
    const parried = foeShots.filter((s) => s.life > 0 && inReach(s.x, s.y, 40))
    for (const s of parried) { s.life = 0; state.score += 20 }
    if (parried.length) { addEffect('text', hero.x, hero.y - 190, 'Paré !'); landed = true }
    if (!landed) { sound('throw'); return }
    // Combo : les coups qui touchent à moins de 1,2 s d'écart s'additionnent ; un coup puissant à partir du 3e conclut.
    hero.hits = state.time - (hero.lastHit ?? -9) < 1.2 ? hero.hits + 1 : 1
    hero.lastHit = state.time
    const finisher = kick && hero.hits >= 3
    state.hitstop = finisher ? 0.13 : kick ? 0.08 : 0.045 // arrêt sur image : le coup « pèse »
    state.shake = Math.max(state.shake, finisher ? 0.26 : kick ? 0.14 : 0.07)
    const hitY = hero.y - hero.z - (name === 'lowkick' ? 35 : name === 'uppercut' || name === 'roundhouse' ? 120 : 95)
    const hitX = hero.x + hero.facing * reach * 0.75
    addSheet(finisher ? (hero.hits % 2 ? 'pow-paf' : 'pow-bam') : kick ? 'crit-hit' : 'hit-spark', hitX, hitY, hero.facing)
    if (finisher) {
      const bonus = 100 * hero.hits
      state.score += bonus
      addEffect('text', hero.x, hitY - 70, `COMBO x${hero.hits} · +${bonus}`)
      sound('stamp')
      hero.hits = 0
    }
  }

  function heroPose() {
    if (hero.hp <= 0) return 'hero-tired'
    if (hero.hurt > HERO.invulnerable - 0.35) return 'hero-hurt'
    if (hero.pose === 'notebook') return 'hero-throw-notebook'
    if (hero.pose === 'pens') return 'hero-throw-pens'
    if (STRIKES[hero.pose]) {
      const t = 1 - hero.poseTime / hero.poseDur // armer, frapper, revenir
      return `hero-${hero.pose}-${t < 0.2 ? 1 : t < 0.65 ? 2 : 3}`
    }
    if (hero.pose === 'victory') return 'hero-victory'
    if (hero.z > 4) return 'hero-jump'
    if (hero.pose === 'angry') return 'hero-angry'
    if (hero.runTime > RUN_AFTER) return `hero-run-${Math.floor(hero.walk * 8) % 2 + 1}`
    if (hero.moving) return walkFrame('hero', hero.walk)
    if (hero.hp <= 20) return 'hero-tired' // à bout de souffle
    return 'hero-idle'
  }

  function updateHero(dt) {
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
    const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0)
    hero.moving = Boolean(dx || dy)
    const norm = dx && dy ? Math.SQRT1_2 : 1
    // Course : en avançant sans s'arrêter, Léon accélère.
    hero.runTime = dx ? hero.runTime + dt : 0
    hero.slow = Math.max(0, hero.slow - dt)
    const sprint = (hero.runTime > RUN_AFTER ? 1.3 : 1) * (hero.slow > 0 ? 0.55 : 1) // un rapport de consultant ralentit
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

    if (keys.punch && !hero.punchHeld && hero.cooldown <= 0) melee(PUNCHES)
    else if (keys.kick && !hero.kickHeld && hero.cooldown <= 0) melee(KICKS)
    hero.punchHeld = keys.punch
    hero.kickHeld = keys.kick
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
    hero.hp = Math.max(0, hero.hp - amount * HIT_PCT)
    hero.hurt = HERO.invulnerable
    hero.hits = 0 // un coup reçu casse le combo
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
    if (def.boss) { ui.bossName.textContent = def.boss; ui.bossBar.hidden = false; updateHud() }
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
        foeShots.push({ kind: e.def.shot || 'coffee-cup', x: e.x + e.facing * 34, y: e.y, vx: e.facing * 360, damage: 1, spin: 0, life: 2 })
        e.attack = 0.4
        e.timer = rand(1.7, 2.7)
      } else if (e.def.charge && e.state !== 'charge' && Math.abs(dx) < 360 && Math.abs(dy) < 22 && e.timer <= 0) {
        e.state = 'charge'; e.timer = 0.9; e.attack = 0.9
      }
      if (e.state === 'charge' && e.timer <= 0) { e.state = 'walk'; e.timer = e.def.boss ? rand(0.5, 1) : rand(1.2, 2) }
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

  function hitEnemy(e, damage, knock = 14) {
    e.hp -= damage
    e.x += Math.sign(e.x - hero.x || 1) * knock // recule sous le coup
    e.knocked = knock >= 50 // coup de pied : renversé
    e.hit = e.knocked ? 0.4 : 0.16 // renversé : on voit la chute plus longtemps
    addEffect('pow', e.x, e.y - 110 * depthScale(e.y))
    sound('hit')
    if (e.hp <= 0 && e.state !== 'dizzy') {
      e.state = 'dizzy'; e.timer = 1.3
      state.waveKos += 1
      state.score += e.def.score
      if (e.def.boss) { ui.bossBar.hidden = true; state.shake = 0.4 }
      addEffect('text', e.x, e.y - 200, `+${e.def.score}`)
      sound('ko')
      const roll = Math.random()
      const kind = roll < 0.18 ? 'coffee' : roll < 0.4 ? 'pen-case' : roll < 0.52 ? 'notebooks-pack' : null
      if (kind) pickups.push({ kind, x: e.x, y: e.y, age: 0 })
      updateHud()
    }
  }

  // ─── Monsieur RH, dans la salle du conseil ───────────────────────────────
  // Phase 1 : lettres et tampon. Phase 2 (sous la moitié de sa vie) : plus rapide, charges à travers la salle,
  // tampons « LICENCIÉ » posés au sol. Phase 3 (sous le quart) : le SMS de licenciement collectif part à la fin
  // du compte à rebours ; les carnets ne lui font plus rien, il faut le toucher.
  const BOSS_HOME = 800
  function startBoss(withDialog = true) {
    boss = {
      x: BOSS_HOME, y: 470, hp: 60, maxHp: 60, timer: 1.6, vy: 70, hit: 0, pose: 'idle', poseTime: 0, summon: 8, defeated: false, volley: 0,
      phase: 1, charge: 'none', chargeTime: 0, chargeIn: 6, stampIn: 2, sendTime: 10, countdown: 0
    }
    ui.bossName.textContent = 'MONSIEUR RH'
    updateHud()
    render(0)
    const fight = () => {
      setMusic('boss'); resumePlay()
      Object.assign(hero, { pose: 'angry', poseTime: 1 })
      ui.bossBar.hidden = false
      showBanner('MONSIEUR RH !', 1.8, `⏱ ${state.clock}`)
      sound('boss')
    }
    if (withDialog && !state.seen.has('boss')) { state.seen.add('boss'); runDialog('boss', fight) } else fight()
  }

  function enterPhase(phase) {
    boss.phase = phase
    state.shake = 0.4
    sound('boss')
    if (phase === 2) { boss.chargeIn = 2; showBanner('MONSIEUR RH S’ÉNERVE !', 1.6, 'Attention aux tampons au sol') }
    if (phase === 3) {
      Object.assign(boss, { charge: 'none', x: BOSS_HOME, countdown: boss.sendTime, timer: 1.5 })
      foeShots = []
      showBanner('LE SMS FATAL !', 2.2, 'Touchez-le avant l’envoi !')
      sound('alarm')
    }
  }

  function updateBoss(dt) {
    if (!boss || boss.defeated) return
    boss.hit = Math.max(0, boss.hit - dt)
    boss.kicked = Math.max(0, (boss.kicked || 0) - dt)
    boss.poseTime -= dt
    if (boss.poseTime <= 0) boss.pose = 'idle'
    const phase = boss.hp <= boss.maxHp / 4 ? 3 : boss.hp <= boss.maxHp / 2 ? 2 : 1
    if (phase > boss.phase) enterPhase(phase)
    const enraged = boss.phase >= 2

    if (enraged) {
      boss.stampIn -= dt
      if (boss.stampIn <= 0) {
        // Un tampon sous les pieds de Léon, un autre au hasard : ils s'annoncent (cercle rouge) avant de tomber.
        stamps.push({ x: hero.x, y: hero.y, warn: 0.8, life: 3.5 })
        stamps.push({ x: rand(140, W - 200), y: rand(state.groundTop + 15, state.groundBottom - 5), warn: 1, life: 3.5 })
        boss.stampIn = boss.phase === 3 ? rand(2.1, 2.8) : rand(2.6, 3.4)
        boss.pose = 'rage'; boss.poseTime = 0.6
      }
    }

    // Phase 3 : compte à rebours du SMS. Léon doit le toucher avant la fin.
    if (boss.phase === 3) {
      boss.countdown -= dt
      if (Math.ceil(boss.countdown) !== Math.ceil(boss.countdown + dt)) sound('alarm') // un bip par seconde
      boss.y += boss.vy * 1.3 * dt
      if (boss.y < state.groundTop + 20 || boss.y > state.groundBottom) { boss.vy *= -1; boss.y = clamp(boss.y, state.groundTop + 20, state.groundBottom) }
      boss.timer -= dt
      if (boss.timer <= 0) {
        for (const lane of [-55, 55]) foeShots.push({ kind: 'letter', x: boss.x - 60, y: clamp(boss.y + lane, state.groundTop, state.groundBottom), vx: -300, damage: 1, spin: 0, life: 4 })
        boss.timer = rand(1.0, 1.4)
      }
      if (Math.abs(hero.x - boss.x) < 90 && Math.abs(hero.y - boss.y) < 40 && hero.z < AIRBORNE && hero.hp > 0) { boss.hp = 0; defeatBoss(); return }
      if (boss.countdown <= 0) {
        // Envoi raté de justesse : Léon prend le choc, Monsieur RH recommence, plus vite.
        state.shake = 0.7
        damageHero(3)
        addEffect('text', boss.x, boss.y - 280, 'Réseau saturé… il recommence !')
        boss.sendTime = Math.max(5, boss.sendTime - 1.5)
        boss.countdown = boss.sendTime
      }
      return
    }

    // Charge (phase 2) : annonce, course vers Léon, retour à sa place.
    if (boss.charge !== 'none') {
      boss.chargeTime -= dt
      if (boss.charge === 'windup' && boss.chargeTime <= 0) { boss.charge = 'dash'; sound('stamp') }
      else if (boss.charge === 'dash') {
        boss.x -= 640 * dt
        if (Math.abs(boss.x - hero.x) < 70 && Math.abs(boss.y - hero.y) < 34 && hero.z < AIRBORNE) damageHero(3)
        if (boss.x < 90) boss.charge = 'back'
      } else if (boss.charge === 'back') {
        boss.x += 260 * dt
        if (boss.x >= BOSS_HOME) { boss.x = BOSS_HOME; boss.charge = 'none'; boss.chargeIn = rand(4.2, 5.8); boss.timer = 0.8 }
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
      boss.timer = enraged ? rand(0.8, 1.15) : rand(1.2, 1.7)
      sound('throw')
    }
    boss.summon -= dt
    if (boss.summon <= 0) {
      const count = enraged ? 2 : 1
      for (let i = 0; i < count; i += 1) {
        spawnEnemy(Math.random() < 0.5 ? 'consultant' : Math.random() < 0.6 ? 'consultante' : 'guard')
        enemies[enemies.length - 1].x = W + 40 + i * 80
      }
      boss.summon = enraged ? 8 : 10
      boss.pose = 'sms'; boss.poseTime = 0.9
      addEffect('text', boss.x, boss.y - 260, 'Renforts !')
    }
  }

  // Tampons au sol : un cercle rouge prévient, puis le tampon reste quelques secondes. Il ne faut pas marcher dessus.
  function updateStamps(dt) {
    for (const st of stamps) {
      if (st.warn > 0) {
        st.warn -= dt
        if (st.warn <= 0) { sound('stamp'); state.shake = Math.max(state.shake, 0.12) }
        continue
      }
      st.life -= dt
      if (Math.abs(hero.x - st.x) < 50 && Math.abs(hero.y - st.y) < 22 && hero.z < AIRBORNE) damageHero(1)
    }
    stamps = stamps.filter((st) => st.life > 0)
  }

  function hitBoss(damage) {
    if (boss.phase === 3) {
      // Il se protège derrière son téléphone : seul un contact l'arrête.
      if (state.time > state.hintTime) { addEffect('text', boss.x, boss.y - 250, 'Touchez-le !'); state.hintTime = state.time + 1.2 }
      return
    }
    const before = boss.hp
    boss.hp = Math.max(1, boss.hp - damage)
    boss.hit = 0.15
    addEffect('pow', boss.x, boss.y - 140)
    sound('hit')
    state.score += 20
    for (const mark of [boss.maxHp * 3 / 4, boss.maxHp / 2, boss.maxHp / 3]) {
      if (before > mark && boss.hp <= mark) pickups.push({ kind: 'coffee', x: 320, y: rand(state.groundTop + 20, state.groundBottom), age: 0 })
    }
    updateHud()
  }

  function defeatBoss() {
    boss.defeated = true
    boss.pose = 'defeated'
    enemies.forEach((e) => { e.state = 'dizzy'; e.timer = 2 })
    foeShots = []
    stamps = []
    state.shake = 0.6
    addEffect('pow', boss.x, boss.y - 140)
    state.score += 2000
    hero.pose = 'victory'
    jingle([72, 76, 79, 84, 79, 84, 88])
    showBanner('VICTOIRE !', 2, '15 h 00 : le SMS n’est jamais parti')
    updateHud()
    const run = state.run
    window.setTimeout(() => { if (state.run === run && state.mode === 'play') runDialogs(['ending', 'postcredit'], showEnd) }, 2600)
  }

  // ─── Niveaux à un écran (hall, open space, parking, salle du conseil) ───
  function resumePlay() { state.mode = 'play'; showHud(); last = performance.now() }

  function startLevel(id, withDialog = true) {
    const level = LEVELS[id]
    setScene(id)
    Object.assign(state, {
      camX: 0, checkpoint: id, clock: level.clock, waveIndex: 0, waveActive: false, waveKos: 0, pending: 0, pages: 0, race: null,
      allyTimer: 5, nextWaveIn: 1.4, banner: null, run: state.run + 1 // annule les minuteurs du niveau précédent
    })
    // Léon reprend son souffle entre deux niveaux.
    Object.assign(hero, { x: 160, y: (state.groundTop + state.groundBottom) / 2, z: 0, vz: 0, facing: 1, pose: 'idle', hp: HERO.maxHp, slow: 0, hurt: 0 })
    hero.pens = Math.max(hero.pens, 24)
    enemies = []; shots = []; foeShots = []; pickups = []; effects = []; stamps = []; boss = null
    ui.bossBar.hidden = true
    stage(level.title)
    updateHud()
    if (level.boss) { startBoss(withDialog); return }
    render(0)
    const go = () => { setMusic('street'); resumePlay(); showBanner(level.title.toUpperCase(), 2.2, `⏱ ${level.clock}`) }
    if (withDialog && !state.seen.has(level.intro)) { state.seen.add(level.intro); runDialog(level.intro, go) } else go()
  }

  function updateLevel(dt) {
    const level = LEVELS[state.scene]
    if (!level || level.boss) return
    if (state.race) { updateRace(dt); return }
    if (state.waveActive) {
      if (level.allies) allyHelp(dt)
      if (state.waveKos >= state.pending) { state.waveActive = false; state.waveIndex += 1; waveCleared(level) }
    } else if (state.nextWaveIn > 0) {
      state.nextWaveIn -= dt
      if (state.nextWaveIn <= 0) startLevelWave(level)
    }
  }

  function startLevelWave(level) {
    const foes = level.waves[state.waveIndex]
    Object.assign(state, { waveActive: true, pending: foes.length, waveKos: 0 })
    const label = foes.includes('roger') ? 'Roger' : `Vague ${state.waveIndex + 1}/${level.waves.length}`
    stage(label)
    const run = state.run
    const spawn = () => {
      showBanner(label.toUpperCase())
      foes.forEach((type, i) => window.setTimeout(() => { if (state.run === run && state.waveActive) spawnEnemy(type) }, i * 650))
    }
    const dialog = level.waveDialogs?.[state.waveIndex]
    if (dialog && !state.seen.has(dialog)) { state.seen.add(dialog); keysReset(); render(0); runDialog(dialog, () => { resumePlay(); spawn() }, { overGame: true }) } else spawn()
  }

  function waveCleared(level) {
    if (level.pages) {
      // Une page du projet Baobab tombe : la suite reprend quand Léon l'a ramassée.
      pickups.push({ kind: 'page-baobab', x: rand(320, 700), y: rand(state.groundTop + 20, state.groundBottom - 10), age: 0 })
      state.nextWaveIn = Infinity
      showBanner('UNE PAGE DU PROJET !', 1.8, 'Ramassez-la')
      stage(`Pages : ${state.pages}/3`)
      return
    }
    if (state.waveIndex < level.waves.length) { state.nextWaveIn = 1.6; showBanner('ENCORE !') } else finishLevel(level)
  }

  function onPage() {
    state.pages += 1
    state.score += 500
    stage(`Pages : ${state.pages}/3`)
    const level = LEVELS[state.scene]
    const run = state.run
    keysReset()
    runDialog(`page${state.pages}`, () => {
      if (state.run !== run) return
      resumePlay()
      if (state.waveIndex < level.waves.length) state.nextWaveIn = 1.2
      else finishLevel(level)
    }, { overGame: true })
  }

  function finishLevel(level) {
    if (level.race) {
      state.race = { time: 9 }
      state.clock = '14 h 51'
      showBanner('VITE, L’ASCENSEUR !', 2, 'Les portes se ferment')
      sound('alarm')
      return
    }
    endLevel(level)
  }

  function endLevel(level) {
    hero.pose = 'victory'; hero.poseTime = 99
    jingle([72, 76, 79, 84])
    showBanner(`${level.title.toUpperCase()} : TERMINÉ !`)
    const run = state.run
    window.setTimeout(() => {
      if (state.run !== run || state.mode !== 'play') return
      keysReset()
      runDialogs(level.outro, () => startLevel(level.next), { overGame: true })
    }, 1600)
  }

  // Fin du parking : course jusqu'à l'ascenseur de service.
  function updateRace(dt) {
    state.race.time -= dt
    stage(`Ascenseur : ${Math.max(0, Math.ceil(state.race.time))} s`)
    if (hero.x >= ELEVATOR_X) { state.race = null; enemies = []; foeShots = []; endLevel(LEVELS[state.scene]); return }
    if (state.race.time <= 0) {
      state.race.time = 7
      damageHero(1)
      addEffect('text', hero.x, hero.y - 210, 'Roger retient les portes !')
      spawnEnemy(Math.random() < 0.5 ? 'consultant' : 'consultante')
    }
  }

  // Parking : Kévin et Mme Ngo lancent des carnets et des cafés depuis les piliers.
  function allyHelp(dt) {
    state.allyTimer -= dt
    if (state.allyTimer > 0) return
    state.allyTimer = rand(7, 10)
    state.allyTurn = !state.allyTurn
    const x = rand(140, 460)
    pickups.push({ kind: state.allyTurn ? 'notebooks-pack' : 'coffee', x, y: rand(state.groundTop + 10, state.groundBottom - 10), age: 0 })
    addEffect('text', x, 330, state.allyTurn ? 'Kévin : attrapez !' : 'Mme Ngo : un café !')
    sound('pickup')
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
      if (Math.abs(s.x - hero.x) < 30 && Math.abs(s.y - hero.y) < 24 && hero.z < AIRBORNE) {
        if (s.kind === 'report' && hero.hurt <= 0) { hero.slow = 2.2; addEffect('text', hero.x, hero.y - 200, 'Ralenti !') }
        damageHero(s.damage); s.life = 0
      }
    }
    foeShots = foeShots.filter((s) => s.life > 0)

    for (const p of pickups) {
      p.age += dt
      if (Math.abs(p.x - hero.x) < 42 && Math.abs(p.y - hero.y) < 30) {
        p.taken = true
        if (p.kind === 'page-baobab') { onPage(); continue }
        sound('pickup')
        if (p.kind === 'coffee') { hero.hp = Math.min(HERO.maxHp, hero.hp + 15); addEffect('text', p.x, p.y - 80, 'Café ! +15 %') }
        if (p.kind === 'pen-case') { hero.pens += 15; addEffect('text', p.x, p.y - 80, '+15 stylos') }
        if (p.kind === 'notebooks-pack') { hero.pens += 9; state.score += 50; addEffect('text', p.x, p.y - 80, '+9 stylos +50') }
        updateHud()
      }
    }
    pickups = pickups.filter((p) => !p.taken && (p.age < 12 || p.kind === 'page-baobab'))
  }

  // ─── Rue : vagues et progression ─────────────────────────────────────────
  function updateStreet() {
    const wave = WAVES[state.waveIndex]
    if (!state.waveActive && wave && hero.x >= wave.x) {
      state.waveActive = true
      state.camLock = clamp(wave.x - 300, 0, street.width - W)
      state.pending = wave.foes.length
      state.waveKos = 0
      stage(wave.label)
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
        stage(done ? 'Entrez !' : 'En route')
      }
    } else {
      state.camX += (clamp(hero.x - 330, 0, street.width - W) - state.camX) * 0.12
    }
    if (state.waveIndex >= WAVES.length && hero.x >= street.door - 10 && state.mode === 'play') {
      keysReset(); render(0)
      runDialog('street-end', () => startLevel('lobby'), { overGame: true })
    }
  }

  // ─── Dessin ──────────────────────────────────────────────────────────────
  const PROJECTILE_SIZE = { notebook: 40, pen: 11, 'coffee-cup': 34, letter: 38, stamp: 36, report: 40 }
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
    const page = p.kind === 'page-baobab'
    if (!page && p.age > 9 && Math.floor(p.age * 8) % 2) return // clignote avant de disparaître
    const x = screenX(p.x)
    const bob = Math.sin(p.age * 5) * 4
    shadow(x, p.y, 18)
    if (!ready(p.kind)) return
    const img = images[p.kind]
    const h = page ? 62 : 44
    if (page) { // halo doré : on ne peut pas la rater
      ctx.save(); ctx.globalAlpha = 0.35 + Math.sin(p.age * 6) * 0.2; ctx.fillStyle = '#FFE14D'
      ctx.beginPath(); ctx.arc(x, p.y - h / 2 - 6 + bob, h * 0.75, 0, Math.PI * 2); ctx.fill(); ctx.restore()
    }
    const w = h * img.naturalWidth / img.naturalHeight
    ctx.drawImage(img, x - w / 2, p.y - h - 6 + bob, w, h)
  }

  function drawHero() {
    const x = screenX(hero.x)
    const blink = hero.hurt > 0 && Math.floor(hero.hurt * 14) % 2 === 0
    shadow(x, hero.y, 40 * depthScale(hero.y) * Math.max(0.45, 1 - hero.z / 260))
    const bob = hero.z > 0 ? 0 : hero.runTime > RUN_AFTER ? Math.abs(Math.sin(hero.walk * 14)) * 5 : hero.moving ? Math.abs(Math.sin(hero.walk * 12)) * 3 : 0
    drawCharacter(heroPose(), 'hero', x, hero.y + 3 - hero.z - bob, hero.facing, 1, { alpha: blink ? 0.4 : 1, groundY: hero.y, breathe: hero.moving ? null : 0 })
  }

  function drawEnemy(e) {
    const x = screenX(e.x)
    const look = e.def.sprite || e.type
    shadow(x, e.y, (look === 'guard' ? 44 : 34) * depthScale(e.y) * (e.def.boss ? 1.2 : 1))
    const touched = e.hit > 0 && e.state !== 'dizzy'
    const name = e.state === 'dizzy' ? `${look}-dizzy` : touched ? `${look}-${e.knocked ? 'down' : 'hit'}`
      : (e.attack > 0.7 || e.state === 'charge') ? `${look}-attack` : walkFrame(look, e.walk)
    const bob = e.state === 'dizzy' ? 0 : Math.abs(Math.sin(e.walk * 12)) * 3
    drawCharacter(name, e.type, x, e.y + 3 - bob, e.facing, -1, { flash: e.hit > 0, breathe: e.walk, squash: touched ? 0.08 : 0 })
    const top = e.y - SIZES[e.type][1] * depthScale(e.y)
    if (!e.def.boss && e.state !== 'dizzy' && e.state !== 'flee' && e.hp < e.def.hp) {
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x - 24, top - 12, 48, 6)
      ctx.fillStyle = '#E5484D'; ctx.fillRect(x - 24, top - 12, 48 * (e.hp / e.def.hp), 6)
    }
  }

  function drawBoss() {
    if (!boss) return
    const x = screenX(boss.x)
    shadow(x, boss.y, 52 * depthScale(boss.y))
    const map = { idle: 'rh-idle', letters: 'rh-throw-letters', stamp: 'rh-throw-stamp', sms: 'rh-sms', defeated: 'rh-defeated', rage: 'rh-stamp-rage' }
    let name = map[boss.pose]
    if (boss.defeated) name = 'rh-defeated'
    else if (boss.phase === 3) name = 'rh-phone-final'
    else if (boss.kicked > 0) name = 'rh-kicked'
    else if (boss.hit > 0) name = 'rh-hurt'
    else if (boss.charge === 'windup' || boss.charge === 'dash') name = 'rh-charge'
    else if (boss.charge !== 'none' || (boss.phase === 2 && boss.pose === 'idle')) name = 'rh-angry'
    if (name === 'rh-idle') name = walkFrame('rh', state.time * 0.7) // il arpente la salle
    drawCharacter(name, 'rh', x, boss.y + 3, -1, -1, { flash: boss.hit > 0, breathe: 1, squash: boss.hit > 0 ? 0.06 : 0 })
  }

  function drawStamps() {
    for (const st of stamps) {
      const x = screenX(st.x)
      ctx.save()
      if (st.warn > 0) { // cercle rouge qui clignote : le tampon va tomber ici
        ctx.globalAlpha = 0.45 + Math.sin(state.time * 30) * 0.25
        ctx.strokeStyle = '#E5484D'; ctx.lineWidth = 4
        ctx.beginPath(); ctx.ellipse(x, st.y, 54, 16, 0, 0, Math.PI * 2); ctx.stroke()
      } else if (ready('stamp-floor')) {
        ctx.globalAlpha = Math.min(1, st.life * 2)
        ctx.drawImage(images['stamp-floor'], x - 58, st.y - 18, 116, 38)
      }
      ctx.restore()
    }
  }

  // Phase 3 : le téléphone de Monsieur RH et la barre d'envoi du SMS, sur fond rouge qui bat.
  function drawCountdown() {
    if (!boss || boss.defeated || boss.phase !== 3) return
    const left = Math.max(0, boss.countdown)
    const urgent = left < 3
    ctx.save()
    const pulse = (Math.sin(state.time * (urgent ? 16 : 8)) + 1) / 2
    const glow = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85)
    glow.addColorStop(0, 'rgba(180,0,0,0)'); glow.addColorStop(1, `rgba(180,0,0,${0.25 + pulse * 0.25})`)
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H)
    const bx = W / 2 - 230; const by = 300 // sous les bannières, au-dessus des têtes
    ctx.fillStyle = '#0B1320'; ctx.fillRect(bx - 6, by - 34, 392, 70)
    ctx.fillStyle = '#FFFDF8'; ctx.font = '18px Anton, Impact, sans-serif'; ctx.textAlign = 'left'
    ctx.fillText('ENVOI : « LICENCIEMENT COLLECTIF »', bx + 4, by - 10)
    ctx.fillStyle = '#3A4558'; ctx.fillRect(bx + 4, by + 2, 372, 20)
    ctx.fillStyle = urgent ? '#E5484D' : '#FFB020'; ctx.fillRect(bx + 4, by + 2, 372 * (1 - left / boss.sendTime), 20)
    ctx.textAlign = 'center'; ctx.font = '54px Anton, Impact, sans-serif'; ctx.lineWidth = 8; ctx.strokeStyle = '#0B1320'
    ctx.fillStyle = urgent ? '#FF5A5F' : '#FFE14D'
    ctx.strokeText(String(Math.ceil(left)), bx + 430, by + 22); ctx.fillText(String(Math.ceil(left)), bx + 430, by + 22)
    ctx.restore()
  }

  function drawEffects(dt) {
    for (const fx of effects) {
      fx.age += dt
      const x = screenX(fx.x)
      const t = fx.age / fx.life
      if (fx.type === 'sheet') { drawSheet(fx, x, t); continue }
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

  function drawSheet(fx, x, t) {
    const [frames, fw, fh, px, py, cols, k, lift] = FX_SHEETS[fx.name]
    const f = Math.min(frames - 1, Math.floor(t * frames))
    ctx.save()
    ctx.imageSmoothingEnabled = false // garder les pixels nets
    ctx.translate(Math.round(x), Math.round(fx.y + lift * k))
    if (fx.facing < 0) ctx.scale(-1, 1)
    ctx.drawImage(images[`fx/${fx.name}`], (f % cols) * fw, Math.floor(f / cols) * fh, fw, fh, -px * k, -py * k, fw * k, fh * k)
    ctx.restore()
  }

  // Compteur de combo au-dessus de Léon, qui grossit à chaque coup.
  function drawCombo() {
    if (!hero || hero.hits < 2) return
    const since = state.time - hero.lastHit
    if (since > 1.2) return
    const pop = 1 + Math.max(0, 0.15 - since) * 4
    ctx.save()
    ctx.translate(screenX(hero.x), hero.y - hero.z - 215 * depthScale(hero.y))
    ctx.scale(pop, pop)
    ctx.globalAlpha = Math.min(1, (1.2 - since) * 3)
    ctx.font = '30px Anton, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 6
    ctx.strokeStyle = '#0B1320'; ctx.fillStyle = hero.hits >= 3 ? '#FF7A2A' : '#FFE14D'
    ctx.strokeText(`${hero.hits} COUPS !`, 0, 0); ctx.fillText(`${hero.hits} COUPS !`, 0, 0)
    ctx.restore()
  }

  function drawBanner(dt) {
    if (!state.banner) return
    state.banner.life -= dt
    if (state.banner.life <= 0) { state.banner = null; return }
    ctx.save(); ctx.globalAlpha = Math.min(1, state.banner.life * 2)
    ctx.font = '62px Anton, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 9
    ctx.strokeStyle = '#0B1320'; ctx.fillStyle = '#FFE14D'
    ctx.strokeText(state.banner.text, W / 2, 200); ctx.fillText(state.banner.text, W / 2, 200)
    if (state.banner.sub) {
      ctx.font = '28px Anton, Impact, sans-serif'; ctx.lineWidth = 6; ctx.fillStyle = '#FFFDF8'
      ctx.strokeText(state.banner.sub, W / 2, 246); ctx.fillText(state.banner.sub, W / 2, 246)
    }
    ctx.restore()
  }

  // Flèche « avancez » quand la voie est libre.
  function drawGoArrow() {
    if (state.mode !== 'play' || !(state.race || (state.scene === 'street' && !state.waveActive))) return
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
    drawStamps()
    for (const p of pickups) drawPickup(p)
    const actors = enemies.map((e) => ({ y: e.y, draw: () => drawEnemy(e) }))
    if (hero) actors.push({ y: hero.y, draw: drawHero })
    if (boss) actors.push({ y: boss.y, draw: drawBoss })
    actors.sort((a, b) => a.y - b.y).forEach((actor) => actor.draw())
    for (const s of foeShots) drawProjectile(s)
    for (const s of shots) drawProjectile(s)
    drawEffects(dt)
    drawCombo()
    drawGoArrow()
    drawCountdown()
    drawBanner(dt)
    ctx.restore()
  }

  // ─── Boucle principale ───────────────────────────────────────────────────
  let last = performance.now()
  function step(dt) {
    if (state.hitstop > 0) { state.hitstop -= dt; render(0); return } // arrêt sur image : tout se fige
    state.time += dt
    state.shake = Math.max(0, state.shake - dt)
    if (hero.hp > 0) updateHero(dt)
    if (state.scene === 'street') updateStreet()
    else updateLevel(dt)
    if (state.mode !== 'play') return
    updateEnemies(dt)
    updateBoss(dt)
    updateStamps(dt)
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
    const pct = Math.round((hero.hp / HERO.maxHp) * 100)
    ui.lifeFill.style.width = `${pct}%`
    ui.lifeFill.className = pct <= 25 ? 'is-low' : pct <= 50 ? 'is-mid' : ''
    ui.lifeText.textContent = `${pct} %`
    ui.life.setAttribute('aria-valuenow', pct)
    ui.pens.textContent = hero.pens
    ui.score.textContent = state.score
    ui.heroName.textContent = FULL_NAME
    const big = boss || enemies.find((e) => e.def.boss) // Monsieur RH, ou Roger dans le hall
    if (big) ui.bossLife.style.width = `${(Math.max(0, big.hp) / (big.maxHp || big.def.hp)) * 100}%`
  }

  // ─── Écrans ──────────────────────────────────────────────────────────────
  function hideScreens() { [ui.logo, ui.pause, ui.over, ui.end].forEach((s) => { s.hidden = true }); ui.vn.hidden = true }

  function resetRun() {
    hero = newHero()
    enemies = []; shots = []; foeShots = []; pickups = []; effects = []; stamps = []; boss = null
    setScene('street')
    Object.assign(state, { time: 0, camX: 0, waveIndex: 0, waveActive: false, waveKos: 0, shake: 0, banner: null, run: state.run + 1, checkpoint: 'street', clock: STREET_CLOCK, race: null, pages: 0 })
    ui.bossBar.hidden = true
    stage('En route')
    updateHud()
  }

  function startStreet() {
    hideScreens()
    resetRun()
    state.mode = 'play'
    showHud()
    setMusic('street')
    showBanner('EN ROUTE POUR BIGCORP ! ➜', 2.2, `⏱ ${STREET_CLOCK} · présentation à 15 h`)
    if (!state.seen.has('tuto')) {
      state.seen.add('tuto')
      window.setTimeout(() => { if (hero) addEffect('text', hero.x + 150, hero.y - 210, isTouch ? 'Joystick à gauche · Poing, Pied, Carnet, Stylos, Saut à droite' : 'U : poings · I : pieds · J : carnet · K : stylos · Espace : saut') }, 2300)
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
    $('over-text').textContent = fill(OVER_TEXT[state.checkpoint])
    $('btn-retry').textContent = RETRY_TEXT[state.checkpoint]
    ui.over.hidden = false
  }

  const OVER_TEXT = {
    street: 'Les employés de BigCorp ont arrêté {nom} en pleine rue… Relevez-vous : la présentation est à 15 h, et la famille compte sur vous !',
    lobby: 'L’accueil de BigCorp a barré la route à {nom}… Relevez-vous : les ascenseurs sont juste derrière !',
    office: 'Les collègues ont plaqué {nom} au sol… Relevez-vous : les pages sont encore dans l’étage, et deux ans de travail ne s’abandonnent pas !',
    parking: 'Les consultants ont « optimisé » {nom}… Relevez-vous : Kévin, Mme Ngo et Roger vous attendent à l’ascenseur !',
    boardroom: 'Monsieur RH a eu le dernier mot… pour cette fois. Relevez-vous : deux cents familles comptent sur vous !'
  }
  const RETRY_TEXT = { street: 'Réessayer la rue', lobby: 'Réessayer le hall', office: 'Réessayer l’open space', parking: 'Réessayer le parking', boardroom: 'Réessayer contre Monsieur RH' }

  function retry() {
    hideScreens()
    const score = state.score
    const checkpoint = state.checkpoint
    if (checkpoint === 'street') { startStreet(); state.score = score; updateHud() } else { resetRun(); state.score = score; startLevel(checkpoint, false) }
  }

  function showEnd() {
    state.mode = 'end'
    ui.hud.hidden = true
    ui.pad.hidden = true
    $('end-title').textContent = 'FIN… ou presque.'
    $('end-text').textContent = fill('{nom} est tombé, il s’est relevé, et il a gagné sa journée. Et vous, votre CV est-il prêt pour la suite ? Créez-le en dix minutes sur DouzCV.')
    $('end-score').textContent = state.score
    $('btn-douzcv').href = DOUZCV_URL
    ui.end.hidden = false
  }

  // ─── Logo puis saisie du nom ─────────────────────────────────────────────
  // Toutes les images (environ 18 Mo) doivent être chargées avant de jouer : sur réseau mobile,
  // cela peut prendre une minute. On affiche donc l'avancement, et un appui pendant le chargement
  // est retenu : le jeu démarre tout seul dès que tout est prêt.
  let logoReady = false
  let startWhenReady = false
  let loadedCount = 0
  const logoPress = $('logo-press')
  const logoLoader = $('logo-loader')
  const showLoading = () => {
    const percent = Math.round((loadedCount / loading.length) * 100)
    logoLoader.firstElementChild.style.width = percent + '%'
    logoLoader.setAttribute('aria-valuenow', percent)
    logoPress.textContent = `Chargement du jeu… ${percent} %` + (startWhenReady ? ' · il démarre tout seul' : '')
  }
  loading.forEach((promise) => promise.then(() => { loadedCount++; if (!logoReady) showLoading() }))
  showLoading()
  Promise.all([...loading, new Promise((resolve) => window.setTimeout(resolve, 4300))]).then(() => {
    measureStreet()
    logoReady = true
    logoPress.textContent = 'Appuyez pour commencer'
    logoPress.classList.add('is-ready')
    logoLoader.classList.add('is-done')
    if (startWhenReady) leaveLogo()
  })
  ui.logo.classList.add('is-shaking')

  // Musique d'ambiance dès l'écran titre (les navigateurs attendent parfois un premier geste).
  startTitleMusic()
  TITLE_EVENTS.forEach((type) => window.addEventListener(type, startTitleMusic, true))

  function leaveLogo() {
    if (state.mode !== 'logo') return
    if (!logoReady) {
      // Appui pendant le chargement : plein écran tout de suite (il faut le geste), départ dès que c'est prêt.
      if (!startWhenReady) { startWhenReady = true; enterFullscreen(); showLoading() }
      return
    }
    sound('stamp')
    enterFullscreen()
    startStory()
  }
  ui.logo.addEventListener('click', leaveLogo)

  // Téléphone : plein écran et paysage dès le premier appui (si le navigateur le permet).
  // Dans l'application installée (écran d'accueil), on bascule aussi en paysage, même sans plein écran.
  function lockLandscape() {
    try { return Promise.resolve(window.screen.orientation?.lock?.('landscape')).catch(() => { }) } catch { return Promise.resolve() }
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

  // Écran « Tournez votre téléphone » : il recouvre le logo, donc le bouton fait ce que ferait l'appui
  // sur le logo (plein écran + paysage, possible sur Android). Si l'écran reste en portrait
  // (iPhone, rotation bloquée), on explique comment débloquer la rotation.
  $('btn-rotate').addEventListener('click', () => {
    const hint = $('rotate-hint')
    hint.classList.remove('is-shown')
    enterFullscreen()
    window.setTimeout(() => { if (portraitQuery.matches) hint.classList.add('is-shown') }, 800)
  })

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
    state, keys, step, startStory, startStreet, startBoss, startLevel, LEVELS, runDialog, advanceDialog, endDialog, tickDialog, street, WAVES, vn, music, setMusic, joystick,
    get hero() { return hero }, get enemies() { return enemies }, get boss() { return boss }, get foeShots() { return foeShots }, get pickups() { return pickups },
  }

  requestAnimationFrame(frame)
})()
