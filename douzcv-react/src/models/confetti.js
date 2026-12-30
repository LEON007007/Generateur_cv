/**
 * Bandes de papier tirées par deux canons, puis pluie sans fin jusqu'à dry(). Tout est peint sur un seul canvas.
 */
const COLORS = [['#FFE14D', '#D9B100'], ['#FFD21A', '#C99B00'], ['#2A3A55', '#0B1320'], ['#22B573', '#15804F'], ['#F2F4F8', '#C5CBD6'], ['#FF8A3D', '#C75E17']]
const FULL_TURN = 6.283
const FEW_PAPERS = 90
const between = (min, max) => min + Math.random() * (max - min)

function paper(x, y, vx, vy, isStreamer = false) {
  const [front, back] = COLORS[Math.floor(Math.random() * COLORS.length)]
  return {
    x, y, vx, vy, isStreamer, front, back,
    width: isStreamer ? between(5, 7) : between(5, 10),
    length: isStreamer ? between(70, 140) : between(20, 50),
    angle: between(0, FULL_TURN), spin: isStreamer ? between(-0.55, 0.55) : between(-2.5, 2.5),
    face: between(0, FULL_TURN), flip: between(3, 9), bend: between(-11, 11),
    fall: isStreamer ? between(95, 140) : between(105, 195), wave: between(0, FULL_TURN), sway: between(25, 70)
  }
}

export function createConfetti(canvas, onEmpty) {
  const c = canvas.getContext('2d')
  let papers = []
  let smokes = []
  let isDry = false
  let frame = 0
  let width = 0
  let height = 0
  let before = 0
  let pace = 0.016

  const resize = () => {
    const scale = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2)
    width = window.innerWidth
    height = window.innerHeight
    canvas.width = width * scale
    canvas.height = height * scale
    c.setTransform(scale, 0, 0, scale, 0, 0)
    c.lineJoin = 'round'
  }

  const move = (dt) => {
    for (const p of papers) {
      // L'air freine fort : la bande part d'un coup, puis flotte.
      p.vx -= p.vx * 3.9 * dt
      p.vy += (p.fall - p.vy) * 3.9 * dt
      p.wave += dt * 2.1
      p.x += (p.vx + Math.sin(p.wave) * p.sway) * dt
      p.y += p.vy * dt
      p.angle += p.spin * dt
      p.face += p.flip * dt
    }
    const isBelow = (p) => p.y > height + 80
    // Téléphone lent (moins de 35 images par seconde) : une partie des bandes ne repart pas.
    let extra = isDry ? Infinity : pace > 0.028 ? papers.length - FEW_PAPERS : 0
    papers = papers.filter((p) => !isBelow(p) || extra-- <= 0)
    for (const p of papers.filter(isBelow)) Object.assign(p, { x: between(0, width), y: -60 - between(0, height * 0.5), vx: 0, vy: p.fall })
    for (const s of smokes) {
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.vx *= 1 - 3 * dt
      s.vy *= 1 - 3 * dt
      s.r += (s.isFlash ? 130 : 42) * dt
      s.life -= dt * (s.isFlash ? 6 : 1.05)
    }
    smokes = smokes.filter((s) => s.life > 0)
  }

  // Serpentin : un ruban enroulé ; le dos de la bande est plus sombre.
  const drawStreamer = (p) => {
    const turns = p.length / 17
    const points = Math.round(turns * 10)
    for (const side of [-1, 1]) {
      c.strokeStyle = side > 0 ? p.front : p.back
      c.lineWidth = p.width
      c.beginPath()
      let isDrawing = false
      for (let i = 0; i <= points; i += 1) {
        const a = (i / points) * turns * FULL_TURN + p.face * 0.35
        const isSeen = Math.sin(a) * side >= -0.12
        if (isSeen) c[isDrawing ? 'lineTo' : 'moveTo']((i / points - 0.5) * p.length + Math.sin(a) * 3, Math.cos(a) * 9)
        isDrawing = isSeen
      }
      c.stroke()
    }
  }

  const draw = () => {
    c.clearRect(0, 0, width, height)
    for (const s of smokes) {
      c.globalAlpha = s.life * (s.isFlash ? 0.95 : 0.5)
      const glow = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r)
      glow.addColorStop(0, s.isFlash ? '#FFFFFF' : '#C9CED8')
      glow.addColorStop(0.45, s.isFlash ? '#FFE14D' : 'rgba(201,206,216,.7)')
      glow.addColorStop(1, s.isFlash ? 'rgba(255,160,40,0)' : 'rgba(201,206,216,0)')
      c.fillStyle = glow
      c.beginPath()
      c.arc(s.x, s.y, s.r, 0, FULL_TURN)
      c.fill()
    }
    c.globalAlpha = 1
    for (const p of papers) {
      if (p.y < -90) continue
      c.save()
      c.translate(p.x, p.y)
      c.rotate(p.angle)
      if (p.isStreamer) drawStreamer(p)
      else {
        const face = Math.cos(p.face)
        c.strokeStyle = face > 0 ? p.front : p.back
        c.lineWidth = Math.max(1.2, p.width * Math.abs(face))
        c.beginPath()
        c.moveTo(-p.length / 2, 0)
        c.quadraticCurveTo(0, p.bend * Math.sin(p.face * 0.6), p.length / 2, 0)
        c.stroke()
      }
      c.restore()
    }
  }

  const tick = (now) => {
    const elapsed = (now - before) / 1000
    before = now
    pace += (Math.min(elapsed, 0.1) - pace) * 0.05
    move(Math.min(elapsed, 0.034))
    draw()
    // Le guide fermé emporte le canvas avec lui.
    if (!canvas.isConnected || (isDry && !papers.length)) onEmpty()
    else frame = requestAnimationFrame(tick)
  }

  return {
    start() {
      resize()
      window.addEventListener('resize', resize)
      // La pluie qui prend le relais des canons : elle attend déjà au-dessus de l'écran.
      const count = Math.round(55 * Math.min(Math.max(width / 390, 1), 2))
      for (let i = 0; i < count; i += 1) papers.push(paper(between(0, width), -80 - between(0, height), 0, 110, i % 9 === 0))
      before = performance.now()
      frame = requestAnimationFrame(tick)
    },
    /** (x, y) : la bouche du canon ; direction : 1 vers la droite, -1 vers la gauche. */
    fire(x, y, direction) {
      const shoot = (spread, speed, reach) => {
        const angle = (66 + between(-spread, spread)) * Math.PI / 180
        return [Math.cos(angle) * speed * direction * reach, -Math.sin(angle) * speed]
      }
      const power = height / 844
      for (let i = 0; i < 100; i += 1) papers.push(paper(x, y, ...shoot(25, between(900, 3500) * power, 0.85)))
      for (let i = 0; i < 6; i += 1) papers.push(paper(x, y, ...shoot(24, between(1300, 3200) * power, 0.8), true))
      for (let i = 0; i < 11; i += 1) {
        const [vx, vy] = shoot(30, between(60, 390), 1)
        smokes.push({ x, y, vx, vy, r: between(8, 20), life: 1 })
      }
      smokes.push({ x, y, isFlash: true, vx: 0, vy: 0, r: 46, life: 1 })
    },
    dry() {
      isDry = true
      papers = papers.filter((p) => p.y > -90)
    },
    stop() {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      canvas.remove()
    }
  }
}
