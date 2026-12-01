/*
 * « Licencié par SMS » — petit jeu de bagarre comique en 2D (HTML, CSS, JS, sans dépendance).
 * Léon, licencié par SMS, traverse la rue jusqu'à son entreprise en lançant carnets et stylos sur les
 * employés envoyés par le RH, puis affronte « Monsieur RH » dans le hall.
 *
 * Les images sont dans assets/ (voir PROMPTS.md). Une image absente est remplacée par un dessin simple :
 * le jeu fonctionne avant même que toutes les images soient générées.
 */
(() => {
  'use strict'

  // ─── Réglages ────────────────────────────────────────────────────────────
  const W = 960
  const H = 540
  const GROUND_TOP = 318 // haut de la bande où marchent les personnages
  const GROUND_BOTTOM = 512
  const STREET_END = 3300 // longueur de la rue
  const DOUZCV_URL = 'https://generateur-cv-delta-coral.vercel.app/'

  const HERO = { speed: 240, maxHp: 6, notebooks: 24, pens: 36, invulnerable: 1.1 }
  const ENEMY_TYPES = {
    intern: { name: 'stagiaire', hp: 2, speed: 125, height: 158, color: '#7FB3E6', score: 100, ranged: true, damage: 1 },
    accountant: { name: 'comptable', hp: 3, speed: 105, height: 164, color: '#3C8D5A', score: 150, ranged: false, damage: 1 },
    guard: { name: 'vigile', hp: 6, speed: 150, height: 190, color: '#6B7280', score: 300, ranged: false, damage: 2, charge: true }
  }
  // Vagues de la rue : déclenchées quand Léon atteint la position x.
  const WAVES = [
    { x: 420, label: 'Vague 1', foes: ['intern', 'intern', 'intern'] },
    { x: 1150, label: 'Vague 2', foes: ['intern', 'accountant', 'intern', 'accountant'] },
    { x: 1900, label: 'Vague 3', foes: ['accountant', 'accountant', 'guard', 'intern'] },
    { x: 2650, label: 'Vague 4', foes: ['guard', 'intern', 'accountant', 'guard', 'intern'] }
  ]

  // ─── Images ──────────────────────────────────────────────────────────────
  const IMAGE_NAMES = [
    'hero-idle', 'hero-walk-1', 'hero-walk-2', 'hero-run', 'hero-throw-notebook', 'hero-throw-pens', 'hero-hurt', 'hero-angry',
    'hero-phone', 'hero-jump', 'hero-victory', 'hero-tired',
    'intern-walk-1', 'intern-walk-2', 'intern-attack', 'intern-dizzy',
    'accountant-walk-1', 'accountant-walk-2', 'accountant-attack', 'accountant-dizzy',
    'guard-walk-1', 'guard-walk-2', 'guard-attack', 'guard-dizzy',
    'rh-idle', 'rh-sms', 'rh-throw-letters', 'rh-throw-stamp', 'rh-hurt', 'rh-angry', 'rh-defeated', 'rh-surrender',
    'notebook', 'notebook-red', 'pen', 'pen-red', 'coffee-cup', 'letter', 'stamp', 'coffee', 'notebooks-pack', 'pen-case', 'star', 'heart',
    'bg-home', 'bg-street', 'bg-lobby', 'scene-morning', 'scene-sms', 'scene-angry', 'scene-ending'
  ]
  const images = {}
  for (const name of IMAGE_NAMES) {
    const img = new Image()
    img.src = `assets/${name}.png`
    images[name] = img
  }
  const ready = (name) => images[name]?.complete && images[name].naturalWidth > 0
  // Première image disponible parmi plusieurs noms (ex. une pose pas encore générée → pose de repli).
  const firstReady = (...names) => names.find(ready)

  // ─── Éléments de la page ─────────────────────────────────────────────────
  const $ = (id) => document.getElementById(id)
  const canvas = $('game')
  const ctx = canvas.getContext('2d')
  const ui = {
    hud: $('hud'), hearts: $('hud-hearts'), notebooks: $('hud-notebooks'), pens: $('hud-pens'), stage: $('hud-stage'),
    score: $('hud-score'), bossBar: $('boss-bar'), bossLife: $('boss-life'), pad: $('pad'),
    title: $('screen-title'), story: $('screen-story'), pause: $('screen-pause'), over: $('screen-over'), end: $('screen-end')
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
        throw: [520, 260, 0.08, 'triangle', 0.12], pens: [880, 440, 0.07, 'square', 0.06], hit: [180, 70, 0.12, 'sawtooth', 0.12],
        hurt: [140, 60, 0.25, 'square', 0.14], pickup: [600, 1200, 0.15, 'sine', 0.12], ko: [400, 90, 0.35, 'triangle', 0.14],
        boss: [90, 60, 0.5, 'sawtooth', 0.12], win: [520, 1040, 0.5, 'triangle', 0.14]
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

  // ─── Commandes ───────────────────────────────────────────────────────────
  const keys = { up: false, down: false, left: false, right: false, notebook: false, pens: false }
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', KeyZ: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left',
    ArrowRight: 'right', KeyD: 'right', KeyJ: 'notebook', Space: 'notebook', KeyK: 'pens', ShiftLeft: 'pens', ShiftRight: 'pens'
  }
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyP' || event.code === 'Escape') { togglePause(); return }
    if (event.code === 'Enter' && !ui.story.hidden) { $('btn-next').click(); return }
    const key = KEYMAP[event.code]
    if (key && state.mode === 'play') { keys[key] = true; event.preventDefault() }
  })
  window.addEventListener('keyup', (event) => { const key = KEYMAP[event.code]; if (key) keys[key] = false })
  window.addEventListener('blur', () => { Object.keys(keys).forEach((key) => { keys[key] = false }); if (state.mode === 'play') togglePause() })

  // Boutons tactiles : appui maintenu.
  ui.pad.querySelectorAll('[data-key]').forEach((button) => {
    const key = button.dataset.key
    const press = (down) => (event) => { event.preventDefault(); keys[key] = down; button.classList.toggle('is-down', down) }
    button.addEventListener('pointerdown', press(true))
    button.addEventListener('pointerup', press(false))
    button.addEventListener('pointercancel', press(false))
    button.addEventListener('pointerleave', press(false))
  })
  const isTouch = window.matchMedia('(pointer: coarse)').matches

  // ─── État du jeu ─────────────────────────────────────────────────────────
  const state = { mode: 'title', scene: 'street', time: 0, score: 0, camX: 0, waveIndex: 0, waveActive: false, bossStarted: false, shake: 0, banner: null }
  let hero = null
  let enemies = []
  let shots = [] // projectiles de Léon
  let foeShots = [] // projectiles des adversaires
  let pickups = []
  let effects = [] // étoiles, textes qui montent
  let boss = null

  function newHero() {
    return { x: 120, y: 430, hp: HERO.maxHp, notebooks: HERO.notebooks, pens: HERO.pens, facing: 1, cooldown: 0, pose: 'idle', poseTime: 0, hurt: 0, walk: 0 }
  }

  function resetGame() {
    hero = newHero()
    enemies = []; shots = []; foeShots = []; pickups = []; effects = []; boss = null
    Object.assign(state, { scene: 'street', time: 0, score: 0, camX: 0, waveIndex: 0, waveActive: false, waveKos: 0, bossStarted: false, shake: 0, banner: null, run: (state.run || 0) + 1 })
    ui.bossBar.hidden = true
    updateHud()
  }

  // ─── Outils ──────────────────────────────────────────────────────────────
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
  const rand = (min, max) => min + Math.random() * (max - min)
  const depthScale = (y) => 0.82 + 0.18 * ((y - GROUND_TOP) / (GROUND_BOTTOM - GROUND_TOP))
  const screenX = (x) => x - state.camX

  function addEffect(type, x, y, text = '') { effects.push({ type, x, y, text, life: type === 'text' ? 0.9 : 0.6, age: 0 }) }
  function showBanner(text, duration = 1.6) { state.banner = { text, life: duration } }

  // Dessine une image posée sur ses pieds (x centre, y sol), hauteur h, retournée si facing = -1.
  function drawSprite(name, x, y, h, facing = 1, alpha = 1) {
    const img = images[name]
    const ratio = img.naturalWidth / img.naturalHeight
    const w = h * ratio
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(Math.round(x), Math.round(y))
    if (facing < 0) ctx.scale(-1, 1)
    ctx.drawImage(img, -w / 2, -h, w, h)
    ctx.restore()
  }

  function shadow(x, y, w) {
    ctx.fillStyle = 'rgba(0,0,0,.25)'
    ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.22, 0, 0, Math.PI * 2); ctx.fill()
  }

  // Personnage de repli (avant que les images soient générées) : silhouette cartoon simple.
  function drawStandIn(x, y, h, { body, skin = '#8D5A3B', facing = 1, dizzy = false, attack = false, walk = 0, hat = false, tie = null }) {
    const s = h / 160
    ctx.save()
    ctx.translate(x, y)
    if (facing < 0) ctx.scale(-1, 1)
    ctx.lineWidth = 3 * s
    ctx.strokeStyle = '#0B1320'
    const step = Math.sin(walk * 10) * 8 * s
    // jambes
    ctx.fillStyle = '#1F2937'
    ctx.fillRect(-14 * s + step, -60 * s, 12 * s, 60 * s); ctx.strokeRect(-14 * s + step, -60 * s, 12 * s, 60 * s)
    ctx.fillRect(2 * s - step, -60 * s, 12 * s, 60 * s); ctx.strokeRect(2 * s - step, -60 * s, 12 * s, 60 * s)
    // buste
    ctx.fillStyle = body
    ctx.beginPath(); ctx.roundRect(-24 * s, -122 * s, 48 * s, 66 * s, 10 * s); ctx.fill(); ctx.stroke()
    if (tie) { ctx.fillStyle = tie; ctx.fillRect(-3 * s, -118 * s, 6 * s, 34 * s) }
    // bras
    ctx.fillStyle = body
    ctx.save(); ctx.translate(18 * s, -114 * s); ctx.rotate(attack ? -1.4 : 0.15)
    ctx.beginPath(); ctx.roundRect(-5 * s, 0, 11 * s, 46 * s, 5 * s); ctx.fill(); ctx.stroke(); ctx.restore()
    // tête
    ctx.fillStyle = skin
    ctx.beginPath(); ctx.arc(0, -142 * s, 22 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    if (hat) { ctx.fillStyle = '#374151'; ctx.fillRect(-24 * s, -170 * s, 48 * s, 12 * s); ctx.strokeRect(-24 * s, -170 * s, 48 * s, 12 * s) }
    // yeux
    ctx.fillStyle = '#fff'
    ctx.beginPath(); ctx.arc(6 * s, -146 * s, 5 * s, 0, Math.PI * 2); ctx.arc(-8 * s, -146 * s, 5 * s, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#0B1320'
    if (dizzy) { ctx.font = `${12 * s}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('@', 6 * s, -142 * s); ctx.fillText('@', -8 * s, -142 * s) } else {
      ctx.beginPath(); ctx.arc(8 * s, -146 * s, 2.4 * s, 0, Math.PI * 2); ctx.arc(-6 * s, -146 * s, 2.4 * s, 0, Math.PI * 2); ctx.fill()
    }
    ctx.restore()
  }

  function drawStars(x, y, t) {
    for (let i = 0; i < 3; i += 1) {
      const angle = t * 5 + (i * Math.PI * 2) / 3
      const sx = x + Math.cos(angle) * 26
      const sy = y + Math.sin(angle) * 8
      if (ready('star')) { ctx.drawImage(images.star, sx - 9, sy - 9, 18, 18) } else {
        ctx.fillStyle = '#FFE14D'; ctx.strokeStyle = '#0B1320'; ctx.lineWidth = 2
        ctx.beginPath()
        for (let p = 0; p < 10; p += 1) { const r = p % 2 ? 4 : 9; const a = (p * Math.PI) / 5 - Math.PI / 2; ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r) }
        ctx.closePath(); ctx.fill(); ctx.stroke()
      }
    }
  }

  // ─── Léon ────────────────────────────────────────────────────────────────
  function heroPoseImage() {
    if (hero.hp <= 0) return firstReady('hero-tired', 'hero-hurt', 'hero-phone')
    if (hero.hurt > HERO.invulnerable - 0.35) return firstReady('hero-hurt', 'hero-phone', 'hero-idle')
    if (hero.pose === 'notebook') return firstReady('hero-throw-notebook', 'hero-idle')
    if (hero.pose === 'pens') return firstReady('hero-throw-pens', 'hero-throw-notebook', 'hero-idle')
    if (hero.pose === 'victory') return firstReady('hero-victory', 'hero-idle')
    if (hero.moving) return Math.floor(hero.walk * 6) % 2 ? firstReady('hero-walk-2', 'hero-idle') : firstReady('hero-walk-1', 'hero-idle')
    return firstReady('hero-idle')
  }

  function updateHero(dt) {
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
    const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0)
    hero.moving = Boolean(dx || dy)
    const norm = dx && dy ? Math.SQRT1_2 : 1
    hero.x += dx * HERO.speed * norm * dt
    hero.y += dy * HERO.speed * 0.78 * norm * dt
    if (dx) hero.facing = dx
    hero.walk += hero.moving ? dt : 0
    hero.y = clamp(hero.y, GROUND_TOP + 20, GROUND_BOTTOM)
    const minX = state.camX + 50
    const maxX = state.scene === 'street' && state.waveActive ? state.camX + W - 50 : (state.scene === 'street' ? STREET_END + 120 : W - 60)
    hero.x = clamp(hero.x, minX, maxX)

    hero.cooldown -= dt
    hero.poseTime -= dt
    hero.hurt = Math.max(0, hero.hurt - dt)
    if (hero.poseTime <= 0 && hero.pose !== 'victory') hero.pose = 'idle'

    if (keys.notebook && hero.cooldown <= 0) {
      shots.push({ kind: 'notebook', x: hero.x + hero.facing * 40, y: hero.y, vx: hero.facing * 640, damage: 1, spin: 0, life: 1.6 })
      Object.assign(hero, { cooldown: 0.33, pose: 'notebook', poseTime: 0.22 })
      sound('throw')
      updateHud()
    } else if (keys.pens && hero.cooldown <= 0 && hero.pens >= 3) {
      hero.pens -= 3
      for (const lane of [-34, 0, 34]) shots.push({ kind: 'pen', x: hero.x + hero.facing * 40, y: hero.y + lane, vx: hero.facing * 780, damage: 1, spin: 0, life: 1.2 })
      Object.assign(hero, { cooldown: 0.55, pose: 'pens', poseTime: 0.25 })
      sound('pens')
      updateHud()
    } else if (keys.pens && hero.pens < 3 && !keys.notebook) {
      if (!state.emptyWarned) { addEffect('text', hero.x, hero.y - 190, 'Plus de stylos !'); state.emptyWarned = true }
    }
    if (!keys.notebook && !keys.pens) state.emptyWarned = false
  }

  function damageHero(amount) {
    if (hero.hurt > 0 || hero.hp <= 0) return
    hero.hp = Math.max(0, hero.hp - amount)
    hero.hurt = HERO.invulnerable
    state.shake = 0.25
    sound('hurt')
    updateHud()
    if (hero.hp <= 0) window.setTimeout(gameOver, 900)
  }

  // ─── Adversaires ─────────────────────────────────────────────────────────
  function spawnEnemy(type, fromLeft = false) {
    const def = ENEMY_TYPES[type]
    const x = fromLeft ? state.camX - 60 : state.camX + W + rand(40, 220)
    enemies.push({ type, def, x, y: rand(GROUND_TOP + 30, GROUND_BOTTOM), hp: def.hp, state: 'walk', timer: rand(0.4, 1.4), facing: -1, walk: rand(0, 1), hit: 0, attack: 0 })
  }

  function updateEnemies(dt) {
    for (const e of enemies) {
      e.hit = Math.max(0, e.hit - dt)
      e.attack = Math.max(0, e.attack - dt)
      e.timer -= dt
      if (e.state === 'dizzy') {
        if (e.timer <= 0) { e.state = 'flee'; e.facing = 1 }
        continue
      }
      if (e.state === 'flee') { e.x += 260 * dt; e.walk += dt; continue }

      const dx = hero.x - e.x
      const dy = hero.y - e.y
      e.facing = dx < 0 ? -1 : 1
      const reach = e.def.charge ? 80 : 64
      const speed = e.def.speed * (e.state === 'charge' ? 2.6 : 1)
      if (e.def.ranged && Math.abs(dx) < 420 && Math.abs(dx) > 160 && Math.abs(dy) < 30 && e.timer <= 0) {
        // Le stagiaire lance son café.
        foeShots.push({ kind: 'coffee-cup', x: e.x + e.facing * 30, y: e.y, vx: e.facing * 360, damage: 1, spin: 0, life: 2 })
        e.attack = 0.35
        e.timer = rand(1.6, 2.6)
      } else if (e.def.charge && e.state !== 'charge' && Math.abs(dx) < 360 && Math.abs(dy) < 26 && e.timer <= 0) {
        e.state = 'charge'; e.timer = 0.9; e.attack = 0.9
      }
      if (e.state === 'charge' && e.timer <= 0) { e.state = 'walk'; e.timer = rand(1.2, 2) }

      if (Math.abs(dx) > reach - 10 || Math.abs(dy) > 14) {
        e.x += Math.sign(dx) * speed * dt * (Math.abs(dx) > reach - 10 ? 1 : 0)
        e.y += Math.sign(dy) * speed * 0.55 * dt * (Math.abs(dy) > 8 ? 1 : 0)
        e.walk += dt
      }
      if (Math.abs(dx) < reach && Math.abs(dy) < 26 && (e.attack <= 0 || e.state === 'charge')) {
        damageHero(e.def.damage)
        e.attack = 1.1
        if (e.state === 'charge') { e.state = 'walk'; e.timer = 1.6 }
      }
      e.y = clamp(e.y, GROUND_TOP + 20, GROUND_BOTTOM)
    }
    enemies = enemies.filter((e) => !(e.state === 'flee' && e.x > state.camX + W + 120))
  }

  function hitEnemy(e, damage) {
    e.hp -= damage
    e.hit = 0.18
    addEffect('pow', e.x, e.y - e.def.height * depthScale(e.y) * 0.6)
    sound('hit')
    if (e.hp <= 0 && e.state !== 'dizzy') {
      e.state = 'dizzy'; e.timer = 1.3
      if (state.scene === 'street') state.waveKos = (state.waveKos || 0) + 1
      state.score += e.def.score
      addEffect('text', e.x, e.y - e.def.height - 10, `+${e.def.score}`)
      sound('ko')
      dropPickup(e.x, e.y)
      updateHud()
    }
  }

  function dropPickup(x, y) {
    const roll = Math.random()
    const kind = roll < 0.18 ? 'coffee' : roll < 0.46 ? 'notebooks-pack' : roll < 0.66 ? 'pen-case' : null
    if (kind) pickups.push({ kind, x, y, age: 0 })
  }

  // ─── Monsieur RH ─────────────────────────────────────────────────────────
  function startBoss() {
    state.scene = 'lobby'
    state.camX = 0
    hero.x = 140; hero.y = 430
    hero.hp = HERO.maxHp // Léon reprend son souffle avant le combat final
    hero.pens = Math.max(hero.pens, 18)
    enemies = []; shots = []; foeShots = []; pickups = []
    boss = { x: 790, y: 420, hp: 28, maxHp: 28, timer: 1.5, vy: 70, hit: 0, pose: 'idle', poseTime: 0, summon: 6, defeated: false }
    state.bossStarted = true
    ui.bossBar.hidden = false
    ui.stage.textContent = 'Le hall'
    showBanner('MONSIEUR RH !', 2)
    sound('boss')
    updateHud()
  }

  function updateBoss(dt) {
    if (!boss || boss.defeated) return
    boss.hit = Math.max(0, boss.hit - dt)
    boss.poseTime -= dt
    if (boss.poseTime <= 0) boss.pose = 'idle'
    const enraged = boss.hp < boss.maxHp / 2
    boss.y += boss.vy * (enraged ? 1.5 : 1) * dt
    if (boss.y < GROUND_TOP + 40 || boss.y > GROUND_BOTTOM - 4) { boss.vy *= -1; boss.y = clamp(boss.y, GROUND_TOP + 40, GROUND_BOTTOM - 4) }
    boss.timer -= dt
    if (boss.timer <= 0) {
      if (Math.random() < 0.6) {
        // Liasse de lettres de licenciement en éventail.
        boss.volley = (boss.volley || 0) + 1
        const spread = enraged && boss.volley % 2 ? [0] : [-65, 65]
        for (const lane of spread) foeShots.push({ kind: 'letter', x: boss.x - 50, y: clamp(boss.y + lane, GROUND_TOP + 20, GROUND_BOTTOM), vx: -280, damage: 1, spin: 0, life: 3.6 })
        boss.pose = 'letters'
      } else {
        // Tampon « VALIDÉ » visé sur Léon.
        foeShots.push({ kind: 'stamp', x: boss.x - 50, y: hero.y, vx: -480, damage: 2, spin: 0, life: 3 })
        boss.pose = 'stamp'
      }
      boss.poseTime = 0.45
      boss.timer = enraged ? rand(1.1, 1.6) : rand(1.6, 2.3)
      sound('throw')
    }
    boss.summon -= dt
    if (boss.summon <= 0) {
      // Il envoie encore des employés.
      spawnEnemy(Math.random() < 0.6 ? 'intern' : 'accountant')
      enemies[enemies.length - 1].x = W + 40
      boss.summon = enraged ? 6 : 9
      boss.pose = 'sms'; boss.poseTime = 0.8
      addEffect('text', boss.x, boss.y - 230, 'Renforts !')
    }
  }

  function hitBoss(damage) {
    const before = boss.hp
    boss.hp = Math.max(0, boss.hp - damage)
    // Une tasse de café tombe aux deux tiers et au tiers de sa vie.
    for (const mark of [boss.maxHp * 2 / 3, boss.maxHp / 3]) if (before > mark && boss.hp <= mark) pickups.push({ kind: 'coffee', x: 300, y: rand(GROUND_TOP + 40, GROUND_BOTTOM), age: 0 })
    boss.hit = 0.15
    addEffect('pow', boss.x, boss.y - 130)
    sound('hit')
    state.score += 20
    updateHud()
    if (boss.hp <= 0 && !boss.defeated) {
      boss.defeated = true
      boss.pose = 'defeated'
      enemies.forEach((e) => { e.state = 'dizzy'; e.timer = 1 })
      foeShots = []
      state.score += 2000
      hero.pose = 'victory'
      sound('win')
      showBanner('VICTOIRE !', 2.2)
      updateHud()
      window.setTimeout(showEnding, 2300)
    }
  }

  // ─── Projectiles et bonus ────────────────────────────────────────────────
  function updateShots(dt) {
    for (const s of shots) {
      s.x += s.vx * dt; s.spin += dt * 14; s.life -= dt
      for (const e of enemies) {
        if (e.state === 'dizzy' || e.state === 'flee' || s.life <= 0) continue
        if (Math.abs(s.x - e.x) < 34 && Math.abs(s.y - e.y) < 28) { hitEnemy(e, s.damage); s.life = 0 }
      }
      if (boss && !boss.defeated && s.life > 0 && Math.abs(s.x - boss.x) < 50 && Math.abs(s.y - boss.y) < 40) { hitBoss(s.damage); s.life = 0 }
    }
    shots = shots.filter((s) => s.life > 0 && s.x > state.camX - 60 && s.x < state.camX + W + 60)

    for (const s of foeShots) {
      s.x += s.vx * dt; s.spin += dt * 10; s.life -= dt
      if (Math.abs(s.x - hero.x) < 30 && Math.abs(s.y - hero.y) < 26) { damageHero(s.damage); s.life = 0 }
    }
    foeShots = foeShots.filter((s) => s.life > 0)

    for (const p of pickups) {
      p.age += dt
      if (Math.abs(p.x - hero.x) < 40 && Math.abs(p.y - hero.y) < 30) {
        p.taken = true
        sound('pickup')
        if (p.kind === 'coffee') { hero.hp = Math.min(HERO.maxHp, hero.hp + 2); addEffect('text', p.x, p.y - 60, 'Café ! +vie') }
        if (p.kind === 'notebooks-pack') { hero.pens += 9; state.score += 50; addEffect('text', p.x, p.y - 60, '+9 stylos +50') }
        if (p.kind === 'pen-case') { hero.pens += 15; addEffect('text', p.x, p.y - 60, '+15 stylos') }
        updateHud()
      }
    }
    pickups = pickups.filter((p) => !p.taken && p.age < 12)
  }

  // ─── Déroulement de la rue ───────────────────────────────────────────────
  function updateStreet() {
    const wave = WAVES[state.waveIndex]
    if (!state.waveActive && wave && hero.x >= wave.x) {
      state.waveActive = true
      state.camLock = clamp(wave.x - 300, 0, STREET_END - W)
      state.pending = wave.foes.length
      state.waveKos = 0
      const run = state.run
      // Les employés arrivent les uns après les autres (le 4e par la gauche, pour prendre Léon à revers).
      wave.foes.forEach((type, i) => window.setTimeout(() => { if (state.run === run && state.waveActive && state.mode !== 'over') spawnEnemy(type, i === 3) }, i * 650))
      ui.stage.textContent = wave.label
      showBanner(wave.label.toUpperCase())
    }
    if (state.waveActive) {
      state.camX += (state.camLock - state.camX) * 0.1
      if (state.waveKos >= state.pending) {
        state.waveActive = false
        state.waveIndex += 1
        showBanner(state.waveIndex < WAVES.length ? 'EN AVANT ! ➜' : 'L’ENTREPRISE ! ➜')
        ui.stage.textContent = state.waveIndex < WAVES.length ? 'En route' : 'Entrez !'
      }
    } else {
      state.camX += (clamp(hero.x - 320, 0, STREET_END - W + 200) - state.camX) * 0.12
    }
    // Porte de l'entreprise atteinte après la dernière vague.
    if (state.waveIndex >= WAVES.length && hero.x > STREET_END) startBoss()
  }

  // ─── Dessin ──────────────────────────────────────────────────────────────
  // Rue procédurale (remplacée par bg-street.png quand l'image existe).
  const BUILDINGS = Array.from({ length: 30 }, (_, i) => ({ x: i * 150 + ((i * 37) % 50), w: 110 + ((i * 53) % 60), h: 120 + ((i * 71) % 130), c: ['#C9B79C', '#A7B8C8', '#D8C3A5', '#B5C4B1', '#E0D7C6'][i % 5] }))

  function drawBackground() {
    if (state.scene === 'lobby') {
      if (ready('bg-lobby')) { ctx.drawImage(images['bg-lobby'], 0, 0, W, H); return }
      ctx.fillStyle = '#D9DEE5'; ctx.fillRect(0, 0, W, GROUND_TOP)
      ctx.fillStyle = '#C3CAD4'; for (let x = 40; x < W; x += 180) ctx.fillRect(x, 60, 120, GROUND_TOP - 60)
      ctx.fillStyle = '#0B1320'; ctx.font = '700 46px Anton, Impact, sans-serif'; ctx.textAlign = 'center'
      ctx.fillStyle = '#8E2C2C'; ctx.fillRect(W / 2 - 70, 120, 140, GROUND_TOP - 120)
      ctx.fillStyle = '#FFE14D'; ctx.fillText('RH', W / 2, 190)
      ctx.fillStyle = '#E9E4DA'; ctx.fillRect(0, GROUND_TOP, W, H - GROUND_TOP)
      ctx.strokeStyle = 'rgba(0,0,0,.08)'; for (let x = 0; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, GROUND_TOP); ctx.lineTo(x - 120, H); ctx.stroke() }
      return
    }
    if (ready('bg-street')) {
      const img = images['bg-street']
      const scale = H / img.naturalHeight
      const iw = img.naturalWidth * scale
      const offset = -(state.camX % iw)
      for (let x = offset; x < W; x += iw) ctx.drawImage(img, x, 0, iw, H)
      return
    }
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_TOP)
    sky.addColorStop(0, '#FFC979'); sky.addColorStop(1, '#FCE7C2')
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, GROUND_TOP)
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(780 - state.camX * 0.05, 90, 46, 0, Math.PI * 2); ctx.fill()
    for (const b of BUILDINGS) {
      const x = b.x - state.camX * 0.6
      if (x > W || x + b.w < 0) continue
      ctx.fillStyle = b.c; ctx.fillRect(x, GROUND_TOP - b.h, b.w, b.h)
      ctx.strokeStyle = '#0B1320'; ctx.lineWidth = 2; ctx.strokeRect(x, GROUND_TOP - b.h, b.w, b.h)
      ctx.fillStyle = 'rgba(11,19,32,.18)'
      for (let wy = GROUND_TOP - b.h + 14; wy < GROUND_TOP - 20; wy += 26) for (let wx = x + 12; wx < x + b.w - 16; wx += 24) ctx.fillRect(wx, wy, 12, 14)
    }
    // Entreprise au bout de la rue
    const hq = STREET_END - state.camX + 60
    if (hq < W + 300) {
      ctx.fillStyle = '#1F3A5F'; ctx.fillRect(hq, 30, 320, GROUND_TOP - 30); ctx.strokeStyle = '#0B1320'; ctx.lineWidth = 3; ctx.strokeRect(hq, 30, 320, GROUND_TOP - 30)
      ctx.fillStyle = '#8EC5FF'; for (let wy = 50; wy < GROUND_TOP - 90; wy += 34) for (let wx = hq + 18; wx < hq + 300; wx += 40) ctx.fillRect(wx, wy, 26, 22)
      ctx.fillStyle = '#FFE14D'; ctx.font = '30px Anton, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BIGCORP', hq + 160, GROUND_TOP - 70)
      ctx.fillStyle = '#BFE3FF'; ctx.fillRect(hq + 110, GROUND_TOP - 60, 100, 60); ctx.strokeRect(hq + 110, GROUND_TOP - 60, 100, 60)
    }
    // Trottoir et route
    ctx.fillStyle = '#C9C2B6'; ctx.fillRect(0, GROUND_TOP, W, H - GROUND_TOP)
    ctx.fillStyle = '#B5AC9E'
    for (let x = -(state.camX % 90); x < W; x += 90) ctx.fillRect(x, GROUND_TOP, 3, H - GROUND_TOP)
    ctx.fillStyle = '#5C5A57'; ctx.fillRect(0, H - 18, W, 18)
  }

  function drawProjectile(s, foe = false) {
    const x = screenX(s.x)
    const y = s.y - 92 * depthScale(s.y)
    ctx.save(); ctx.translate(x, y)
    const name = s.kind
    if (s.kind !== 'pen') ctx.rotate(s.spin)
    if (ready(name)) { const img = images[name]; const h = s.kind === 'pen' ? 16 : 34; const w = h * img.naturalWidth / img.naturalHeight; if (s.vx < 0 && s.kind === 'pen') ctx.scale(-1, 1); ctx.drawImage(img, -w / 2, -h / 2, w, h) } else {
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#0B1320'
      if (s.kind === 'notebook') { ctx.fillStyle = '#2F6FED'; ctx.fillRect(-15, -11, 30, 22); ctx.strokeRect(-15, -11, 30, 22); ctx.fillStyle = '#fff'; for (let i = -9; i <= 9; i += 6) ctx.fillRect(-13, i - 1, 4, 2) }
      if (s.kind === 'pen') { ctx.fillStyle = '#1E3A8A'; ctx.fillRect(-18, -3, 30, 6); ctx.strokeRect(-18, -3, 30, 6); ctx.fillStyle = '#E5E7EB'; ctx.beginPath(); ctx.moveTo(12, -3); ctx.lineTo(20, 0); ctx.lineTo(12, 3); ctx.fill() }
      if (s.kind === 'coffee-cup') { ctx.fillStyle = '#F4E3C3'; ctx.fillRect(-9, -12, 18, 24); ctx.strokeRect(-9, -12, 18, 24); ctx.fillStyle = '#6B3E1F'; ctx.fillRect(-9, -12, 18, 5) }
      if (s.kind === 'letter') { ctx.fillStyle = '#fff'; ctx.fillRect(-14, -10, 28, 20); ctx.strokeRect(-14, -10, 28, 20); ctx.fillStyle = '#E5484D'; ctx.fillRect(-9, -4, 18, 2); ctx.fillRect(-9, 1, 12, 2) }
      if (s.kind === 'stamp') { ctx.fillStyle = '#B91C1C'; ctx.fillRect(-12, -14, 24, 18); ctx.strokeRect(-12, -14, 24, 18); ctx.fillStyle = '#4B5563'; ctx.fillRect(-16, 4, 32, 8); ctx.strokeRect(-16, 4, 32, 8) }
    }
    ctx.restore()
    if (foe) shadow(x, s.y, 12)
  }

  function drawPickup(p) {
    const x = screenX(p.x)
    const bob = Math.sin(p.age * 5) * 4
    shadow(x, p.y, 16)
    if (ready(p.kind)) { ctx.drawImage(images[p.kind], x - 20, p.y - 46 + bob, 40, 40); return }
    ctx.save(); ctx.translate(x, p.y - 26 + bob); ctx.lineWidth = 2.5; ctx.strokeStyle = '#0B1320'
    if (p.kind === 'coffee') { ctx.fillStyle = '#fff'; ctx.fillRect(-12, -10, 22, 20); ctx.strokeRect(-12, -10, 22, 20); ctx.fillStyle = '#6B3E1F'; ctx.fillRect(-10, -8, 18, 5); ctx.strokeRect(10, -4, 6, 8) }
    if (p.kind === 'notebooks-pack') { ctx.fillStyle = '#2F6FED'; ctx.fillRect(-14, -12, 28, 10); ctx.strokeRect(-14, -12, 28, 10); ctx.fillStyle = '#E5484D'; ctx.fillRect(-14, -2, 28, 10); ctx.strokeRect(-14, -2, 28, 10) }
    if (p.kind === 'pen-case') { ctx.fillStyle = '#F59E0B'; ctx.beginPath(); ctx.roundRect(-16, -8, 32, 16, 8); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#1E3A8A'; ctx.fillRect(-10, -14, 4, 8); ctx.fillRect(-2, -16, 4, 10); ctx.fillRect(6, -13, 4, 7) }
    ctx.restore()
  }

  function drawHero() {
    const s = depthScale(hero.y)
    const x = screenX(hero.x)
    const blink = hero.hurt > 0 && Math.floor(hero.hurt * 14) % 2 === 0
    shadow(x, hero.y, 38 * s)
    const name = heroPoseImage()
    if (name) drawSprite(name, x, hero.y + 4, 186 * s, hero.facing, blink ? 0.35 : 1)
    else drawStandIn(x, hero.y, 170 * s, { body: '#2446C9', facing: hero.facing, tie: '#8E2C2C', attack: hero.pose !== 'idle', walk: hero.walk })
  }

  function drawEnemy(e) {
    const s = depthScale(e.y)
    const x = screenX(e.x)
    const h = e.def.height * s
    shadow(x, e.y, 32 * s)
    const prefix = e.type
    const frame = Math.floor(e.walk * 6) % 2 ? 2 : 1
    const pose = e.state === 'dizzy' ? `${prefix}-dizzy` : e.attack > 0.7 || e.state === 'charge' ? `${prefix}-attack` : `${prefix}-walk-${frame}`
    const name = firstReady(pose, `${prefix}-walk-1`)
    ctx.save()
    if (e.hit > 0) ctx.filter = 'brightness(2.2)'
    // Les images des adversaires regardent vers la gauche : on les retourne s'ils vont à droite.
    if (name) drawSprite(name, x, e.y + 4, h * 1.05, -e.facing)
    else drawStandIn(x, e.y, h, { body: e.def.color, facing: e.facing, dizzy: e.state === 'dizzy', attack: e.attack > 0.7 || e.state === 'charge', walk: e.walk, hat: e.type === 'guard' })
    ctx.restore()
    if (e.state === 'dizzy') drawStars(x, e.y - h - 6, state.time)
    if (e.state !== 'dizzy' && e.state !== 'flee' && e.hp < e.def.hp) {
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x - 22, e.y - h - 14, 44, 5)
      ctx.fillStyle = '#E5484D'; ctx.fillRect(x - 22, e.y - h - 14, 44 * (e.hp / e.def.hp), 5)
    }
  }

  function drawBoss() {
    if (!boss) return
    const s = depthScale(boss.y)
    const x = screenX(boss.x)
    const h = 230 * s
    shadow(x, boss.y, 46 * s)
    const map = { idle: 'rh-idle', letters: 'rh-throw-letters', stamp: 'rh-throw-stamp', sms: 'rh-sms', defeated: 'rh-defeated' }
    const pose = boss.hit > 0 ? 'rh-hurt' : boss.hp < boss.maxHp / 2 && boss.pose === 'idle' ? 'rh-angry' : map[boss.pose]
    const name = firstReady(pose, 'rh-idle')
    ctx.save()
    if (boss.hit > 0) ctx.filter = 'brightness(2)'
    if (name) drawSprite(name, x, boss.y + 4, h, 1)
    else drawStandIn(x, boss.y, h, { body: '#4B5563', skin: '#C68B59', facing: -1, attack: boss.pose === 'letters' || boss.pose === 'stamp', dizzy: boss.defeated, tie: '#DC2626' })
    ctx.restore()
    if (boss.defeated) drawStars(x, boss.y - h - 10, state.time)
  }

  function drawEffects(dt) {
    for (const fx of effects) {
      fx.age += dt
      const x = screenX(fx.x)
      const t = fx.age / fx.life
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - t)
      if (fx.type === 'pow') {
        ctx.translate(x, fx.y); ctx.scale(0.7 + t, 0.7 + t)
        ctx.fillStyle = '#FFE14D'; ctx.strokeStyle = '#0B1320'; ctx.lineWidth = 3
        ctx.beginPath(); for (let p = 0; p < 16; p += 1) { const r = p % 2 ? 10 : 22; const a = (p * Math.PI) / 8; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) } ctx.closePath(); ctx.fill(); ctx.stroke()
        ctx.fillStyle = '#0B1320'; ctx.font = '13px Anton, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PAF', 0, 5)
      } else {
        ctx.fillStyle = '#FFE14D'; ctx.strokeStyle = '#0B1320'; ctx.lineWidth = 4; ctx.font = '22px Anton, Impact, sans-serif'; ctx.textAlign = 'center'
        ctx.strokeText(fx.text, x, fx.y - t * 40); ctx.fillText(fx.text, x, fx.y - t * 40)
      }
      ctx.restore()
    }
    effects = effects.filter((fx) => fx.age < fx.life)
  }

  function drawBanner(dt) {
    if (!state.banner) return
    state.banner.life -= dt
    if (state.banner.life <= 0) { state.banner = null; return }
    const a = Math.min(1, state.banner.life * 2)
    ctx.save(); ctx.globalAlpha = a
    ctx.font = '64px Anton, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 8
    ctx.strokeStyle = '#0B1320'; ctx.fillStyle = '#FFE14D'
    ctx.strokeText(state.banner.text, W / 2, H / 2 - 60); ctx.fillText(state.banner.text, W / 2, H / 2 - 60)
    ctx.restore()
  }

  function render(dt) {
    ctx.save()
    if (state.shake > 0) ctx.translate(rand(-6, 6) * state.shake * 4, rand(-4, 4) * state.shake * 4)
    drawBackground()
    for (const p of pickups) drawPickup(p)
    // Tri par profondeur : ce qui est plus bas à l'écran passe devant.
    const actors = [...enemies.map((e) => ({ y: e.y, draw: () => drawEnemy(e) })), { y: hero.y, draw: drawHero }]
    if (boss) actors.push({ y: boss.y, draw: drawBoss })
    actors.sort((a, b) => a.y - b.y).forEach((actor) => actor.draw())
    for (const s of foeShots) drawProjectile(s, true)
    for (const s of shots) drawProjectile(s)
    drawEffects(dt)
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
    updateEnemies(dt)
    updateBoss(dt)
    updateShots(dt)
    render(dt)
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (state.mode === 'play' && hero) {
      step(dt)
    } else if (state.mode === 'title' || state.mode === 'story') {
      drawIdleBackdrop(now / 1000)
    }
    requestAnimationFrame(frame)
  }

  // Fond animé derrière l'écran titre.
  function drawIdleBackdrop(t) {
    state.camX = (t * 40) % 1200
    drawBackground()
    if (ready('hero-idle')) drawSprite('hero-idle', W / 2, H - 30 + Math.sin(t * 2) * 3, 300)
  }

  // ─── Barre d'informations ────────────────────────────────────────────────
  function updateHud() {
    if (!hero) return
    const full = Math.floor(hero.hp / 2)
    const half = hero.hp % 2
    ui.hearts.textContent = '❤️'.repeat(full) + (half ? '💔' : '') + '🤍'.repeat(HERO.maxHp / 2 - full - half)
    ui.notebooks.textContent = '∞'
    ui.pens.textContent = hero.pens
    ui.score.textContent = state.score
    if (boss) ui.bossLife.style.width = `${(boss.hp / boss.maxHp) * 100}%`
  }

  // ─── Histoire ────────────────────────────────────────────────────────────
  const STORY = [
    { art: 'scene-morning', who: 'Douala, 6 h 45', text: 'Léon prend le petit-déjeuner avec sa femme, Grâce, et leurs deux enfants, Maëlle et Junior. Une belle journée commence…' },
    { art: 'scene-sms', who: 'Bzzz… Bzzz…', text: 'Son téléphone vibre. Un SMS du RH de BigCorp, l’entreprise où il travaille depuis huit ans.', sms: 'Bonjour M. Léon. Suite à la réorganisation, votre contrat prend fin ce jour. Merci de ne plus vous présenter au bureau. Cordialement, Monsieur RH.' },
    { art: 'scene-sms', who: 'Grâce', text: 'Licencié… par SMS ?! Après tout ce que tu as donné à cette entreprise ? Et les enfants, Léon ?' },
    { art: 'scene-angry', who: 'Léon', text: 'Ils vont m’entendre. Je vais aller lui dire ça en face, à Monsieur RH !' },
    { art: 'scene-angry', who: 'Pendant ce temps…', text: 'Prévenu, le RH envoie ses employés barrer la route à Léon. Armé de son sac de carnets et de stylos, Léon fonce vers BigCorp !' }
  ]
  const ENDING = [
    { art: 'scene-ending', who: 'Monsieur RH', text: 'D’accord, d’accord ! On peut… on peut discuter de votre indemnité ! Je retire le SMS !' },
    { art: 'scene-ending', who: 'Léon', text: 'Gardez votre SMS. Un homme de valeur ne supplie pas : je vais refaire mon CV et rejoindre une entreprise qui respecte ses employés.' },
    { art: 'scene-ending', who: 'Quelques semaines plus tard…', text: 'Grâce à un CV impeccable créé sur DouzCV, Léon décroche un poste encore meilleur. Grâce, Maëlle et Junior sont fiers de lui !' }
  ]

  // Image de la scène, ou décor de repli avec les personnages disponibles.
  function paintArt(element, art, slide) {
    element.className = 'story-art'
    element.innerHTML = ''
    element.style.backgroundImage = ''
    if (ready(art)) { element.style.backgroundImage = `url(assets/${art}.png)`; return }
    element.classList.add('placeholder')
    const pose = art === 'scene-sms' ? 'hero-phone' : art === 'scene-angry' ? 'hero-angry' : art === 'scene-ending' ? 'hero-victory' : 'hero-idle'
    const img = document.createElement('img')
    img.src = `assets/${firstReady(pose, 'hero-idle') || 'hero-idle'}.png`
    img.alt = ''
    element.append(img)
    if (art === 'scene-morning' || (art === 'scene-sms' && slide > 1)) {
      // Femme et enfants, en attendant leurs illustrations.
      const family = document.createElement('div')
      family.className = 'family'
      for (const [w, h, c] of [[70, '88%', '#C2410C'], [44, '55%', '#DB2777'], [38, '45%', '#2563EB']]) {
        const span = document.createElement('span')
        Object.assign(span.style, { width: `${w}px`, height: h, background: c })
        family.append(span)
      }
      element.append(family)
    }
    if (art === 'scene-ending' && ready('rh-surrender')) {
      const rh = document.createElement('img')
      rh.src = 'assets/rh-surrender.png'; rh.alt = ''
      element.append(rh)
    }
  }

  let storyIndex = 0
  function showStory(index) {
    const slide = STORY[index]
    paintArt($('story-art'), slide.art, index)
    $('story-who').textContent = slide.who
    $('story-text').textContent = slide.text
    $('phone').hidden = !slide.sms
    if (slide.sms) { $('phone-bubble').textContent = slide.sms; sound('pickup') }
    $('btn-next').textContent = index === STORY.length - 1 ? 'Au combat ! ▸' : 'Suivant ▸'
    const box = document.querySelector('#screen-story .story-box')
    box.style.animation = 'none'; void box.offsetWidth; box.style.animation = ''
  }

  let endIndex = 0
  function showEnding() {
    state.mode = 'end'
    ui.hud.hidden = true
    ui.pad.hidden = true
    ui.end.hidden = false
    endIndex = 0
    $('end-actions').hidden = true
    $('btn-end-next').hidden = false
    showEndSlide()
  }
  function showEndSlide() {
    const slide = ENDING[endIndex]
    paintArt($('end-art'), slide.art, endIndex)
    $('end-who').textContent = slide.who
    $('end-text').textContent = slide.text
    if (endIndex === ENDING.length - 1) {
      $('btn-end-next').hidden = true
      $('end-actions').hidden = false
      $('end-score').textContent = state.score
      $('btn-douzcv').href = DOUZCV_URL
    }
  }

  // ─── Écrans ──────────────────────────────────────────────────────────────
  function hideScreens() { [ui.title, ui.story, ui.pause, ui.over, ui.end].forEach((screen) => { screen.hidden = true }) }

  function startPlay() {
    hideScreens()
    resetGame()
    state.mode = 'play'
    ui.hud.hidden = false
    ui.pad.hidden = !isTouch
    ui.stage.textContent = 'En route'
    showBanner('EN ROUTE POUR BIGCORP ! ➜', 2)
    last = performance.now()
  }

  function togglePause() {
    if (state.mode === 'play') { state.mode = 'pause'; ui.pause.hidden = false; Object.keys(keys).forEach((key) => { keys[key] = false }) } else if (state.mode === 'pause') { state.mode = 'play'; ui.pause.hidden = true; last = performance.now() }
  }

  function gameOver() {
    if (state.mode !== 'play') return
    state.mode = 'over'
    ui.pad.hidden = true
    $('over-score').textContent = state.score
    ui.over.hidden = false
  }

  $('btn-start').addEventListener('click', () => { hideScreens(); state.mode = 'story'; ui.story.hidden = false; storyIndex = 0; showStory(0) })
  $('btn-skip').addEventListener('click', startPlay)
  $('btn-next').addEventListener('click', () => { storyIndex += 1; if (storyIndex >= STORY.length) startPlay(); else showStory(storyIndex) })
  $('btn-resume').addEventListener('click', togglePause)
  $('btn-pause').addEventListener('click', togglePause)
  $('btn-quit').addEventListener('click', () => { hideScreens(); ui.hud.hidden = true; ui.pad.hidden = true; state.mode = 'title'; ui.title.hidden = false })
  $('btn-retry').addEventListener('click', startPlay)
  $('btn-replay').addEventListener('click', startPlay)
  $('btn-end-next').addEventListener('click', () => { endIndex += 1; showEndSlide() })
  $('btn-sound').addEventListener('click', (event) => { muted = !muted; event.currentTarget.textContent = muted ? '🔇' : '🔊'; event.currentTarget.setAttribute('aria-label', muted ? 'Activer le son' : 'Couper le son') })

  // Pour les tests et le réglage de la difficulté depuis la console.
  window.__jeu = { state, keys, get hero() { return hero }, get enemies() { return enemies }, get boss() { return boss }, get foeShots() { return foeShots }, startPlay, startBoss, WAVES, step }

  requestAnimationFrame(frame)
})()
