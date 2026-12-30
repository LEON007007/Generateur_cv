import React, { useEffect, useRef } from 'react'

/* Le coin bas droit du CV se soulève au vent. La feuille (1000 × 1415, comme les images des modèles) est coupée en fines
   bandes parallèles au pli, chacune un peu plus inclinée que la précédente : elle se courbe vraiment. Tout est dessiné dans
   un seul canvas par fiche visible : les mêmes bandes en calques 3D faisaient tomber la page à 14 images par seconde. */
const WIDTH = 1000
const HEIGHT = 1415
const ANGLE = (37 * Math.PI) / 180
const NORMAL = [Math.sin(ANGLE), Math.cos(ANGLE)] // vers le coin
const ALONG = [NORMAL[1], -NORMAL[0]] // le long du pli
const BANDS = 24
const LENGTH = 558
const BAND = LENGTH / BANDS
const START = NORMAL[0] * WIDTH + NORMAL[1] * HEIGHT - LENGTH
const ALONG_FROM = -800
const ALONG_SIZE = 1175
const EYE = 3000
const CENTER = [ALONG[0] * 420 + ALONG[1] * 637, NORMAL[0] * 420 + NORMAL[1] * 637]
const VIEW = { left: 0, top: 640, width: 1080, height: 840 }
const FLAT = `polygon(0 0, 100% 0, 100% ${((START + 2 - NORMAL[0] * WIDTH) / NORMAL[1] / HEIGHT) * 100}%, ${((START + 2 - NORMAL[1] * HEIGHT) / NORMAL[0] / WIDTH) * 100}% 100%, 0 100%)`

const LOOP = 6400
// [moment de la boucle, courbure totale en degrés]
const GUSTS = [[0, 36], [0.14, 95], [0.25, 67], [0.4, 128], [0.53, 86], [0.64, 108], [0.82, 45], [1, 36]]
function bend(time) {
  const at = (((time % LOOP) + LOOP) % LOOP) / LOOP
  const next = GUSTS.findIndex(([moment]) => moment > at)
  const [[from, a], [to, b]] = [GUSTS[next - 1], GUSTS[next]]
  return a + ((b - a) * (1 - Math.cos((Math.PI * (at - from)) / (to - from)))) / 2
}

/** Le coin de la page, tourné pour que chaque bande soit une rangée de pixels. */
function rotatedCorner(scale, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(ALONG_SIZE * scale)
  canvas.height = Math.ceil(LENGTH * scale)
  const context = canvas.getContext('2d')
  context.setTransform(scale * ALONG[0], scale * NORMAL[0], scale * ALONG[1], scale * NORMAL[1], -scale * ALONG_FROM, -scale * START)
  context.beginPath()
  context.rect(0, 0, WIDTH, HEIGHT)
  context.clip()
  paint(context)
  return canvas
}
const plain = (color) => (context) => { context.fillStyle = color; context.fillRect(0, 0, WIDTH, HEIGHT) }

function prepare(canvas, image) {
  const scale = (canvas.parentElement.offsetWidth * Math.min(Math.max(window.devicePixelRatio || 1, 1.6), 2)) / WIDTH
  canvas.width = Math.round(VIEW.width * scale)
  canvas.height = Math.round(VIEW.height * scale)
  const context = canvas.getContext('2d')
  const front = rotatedCorner(scale, (page) => {
    plain('#fff')(page)
    page.drawImage(image, 0, HEIGHT * 0.053, WIDTH, (WIDTH * image.naturalHeight) / image.naturalWidth)
  })
  const back = rotatedCorner(scale, plain('#EFEDE6'))
  const ink = rotatedCorner(scale, plain('#181E2C'))
  const shadow = rotatedCorner(scale, (page) => {
    const fade = page.createLinearGradient(NORMAL[0] * START, NORMAL[1] * START, NORMAL[0] * (START + LENGTH), NORMAL[1] * (START + LENGTH))
    fade.addColorStop(0, 'rgba(11, 19, 32, .34)')
    fade.addColorStop(1, 'rgba(11, 19, 32, .05)')
    plain(fade)(page)
  })
  const project = (distance, lift) => CENTER[1] + ((distance - CENTER[1]) * EYE) / (EYE - lift)

  return (time) => {
    const turn = () => context.setTransform(scale * ALONG[0], scale * ALONG[1], scale * NORMAL[0], scale * NORMAL[1], -scale * VIEW.left, -scale * VIEW.top)
    const lay = (layer, band, zoom, from, height) => {
      turn()
      context.transform(zoom, 0, 0, height / BAND, CENTER[0] * (1 - zoom), from)
      // Un pixel de recouvrement : sans lui, un trait clair se voit entre deux bandes.
      const row = Math.min(BAND * scale + 1, layer.height - band * BAND * scale)
      context.drawImage(layer, 0, band * BAND * scale, layer.width, row, ALONG_FROM, 0, layer.width / scale, row / scale)
    }
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, canvas.width, canvas.height)
    turn()
    // L'ombre commence après la première bande : au ras du pli, elle ferait un trait.
    context.drawImage(shadow, 0, BAND * scale, shadow.width, shadow.height - BAND * scale, ALONG_FROM, START + BAND, shadow.width / scale, shadow.height / scale - BAND)
    let [distance, lift, tilt] = [START, 0, 0]
    for (let band = 0; band < BANDS; band += 1) {
      tilt += ((bend(time - (band / BANDS) * 500) / BANDS) * Math.PI) / 180
      const from = project(distance, lift)
      distance += BAND * Math.cos(tilt)
      lift += BAND * Math.sin(tilt)
      const height = project(distance, lift) - from
      const zoom = EYE / (EYE - lift)
      lay(height > 0 ? front : back, band, zoom, from, height)
      context.globalAlpha = Math.min(0.5, 0.42 * (1 - Math.cos(tilt)))
      lay(ink, band, zoom, from, height)
      context.globalAlpha = 1
    }
  }
}

/** La page. Sans vent (fiche hors de l'écran), une simple image. `phase` décale les fiches voisines, en millisecondes. */
export default function WindyPaper({ src, alt, isWindy, phase, onError }) {
  const page = useRef(null)
  const image = useRef(null)
  const canvas = useRef(null)

  useEffect(() => {
    if (!isWindy) return undefined
    const [sheet, picture] = [page.current, image.current]
    let frame = 0
    const start = () => {
      const draw = prepare(canvas.current, picture)
      draw(LOOP * 0.25 + phase)
      sheet.style.clipPath = FLAT
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      let last = 0
      const tick = (now) => {
        // Trente images par seconde suffisent au vent, et laissent le téléphone respirer.
        if (now - last > 30) { last = now; draw(now + phase) }
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }
    if (picture.complete && picture.naturalWidth) start()
    else picture.addEventListener('load', start, { once: true })
    return () => {
      cancelAnimationFrame(frame)
      picture.removeEventListener('load', start)
      sheet.style.clipPath = ''
    }
  }, [isWindy, phase, src])

  return (
    <span className="paper">
      <span ref={page} className="paper-face"><img ref={image} src={src} alt={alt} loading="lazy" decoding="async" onError={onError} /></span>
      {isWindy && <canvas ref={canvas} className="paper-corner" aria-hidden="true" />}
    </span>
  )
}

/** Ce qu'on devine dessous : la fin d'une lettre signée. */
export const LetterBehind = () => (
  <svg className="paper-letter" viewBox="0 0 318 450" fill="none" aria-hidden="true">
    <path d="M34 302h250M34 312h238M34 322h246M34 332h180M34 350h244M34 360h250M34 370h120" stroke="#B9BEC8" strokeWidth="3" strokeLinecap="round" />
    <path d="M212 408c8-20 14-22 12-11s-9 17 2 12 9-13 14-11-6 12 1 11 8-14 13-12-5 13 2 11 9-10 13-8-2 8 4 7 12-6 21-9M218 414c22-5 44-6 70-4" stroke="#1D3E8A" strokeWidth="1.7" strokeLinecap="round" />
    <text x="254" y="427" textAnchor="middle" fill="#3B4657" fontSize="8">Leon Atangana</text>
  </svg>
)

const WIRE = 'M12.4 55V14.1A11.4 11.4 0 0 1 35.2 14.1V84A14.2 14.2 0 0 1 6.8 84V68'
/** Grand trombone à la couleur du modèle : il tient les feuilles contre la chemise. */
export const PaperClip = () => (
  <svg className="paper-clip" viewBox="0 0 42 110" fill="none" strokeLinecap="round" aria-hidden="true">
    <path d="M12.4 54V75a5 5 0 0 0 15 0V72" stroke="rgba(11,19,32,.1)" strokeWidth="6.8" />
    <path d={WIRE} stroke="rgba(11,19,32,.3)" strokeWidth="6.4" transform="translate(2 3)" />
    <path className="paper-clip-edge" d={WIRE} strokeWidth="5.4" />
    <path className="paper-clip-wire" d={WIRE} strokeWidth="3.7" transform="translate(-.3 -.3)" />
    <path className="paper-clip-shine" d={WIRE} strokeWidth="1.4" transform="translate(-.8 -.6)" />
  </svg>
)

const NOTCHES = Array.from({ length: 40 }, (_, index) => {
  const radius = index % 2 ? 36.5 : 32.5
  return `${(38 + radius * Math.cos((index * Math.PI) / 20)).toFixed(1)},${(38 + radius * Math.sin((index * Math.PI) / 20)).toFixed(1)}`
}).join(' ')
/** Sceau vert « ATS » : il tombe sur la chemise quand la fiche arrive à l'écran. */
export const AtsSeal = () => (
  <span className="ats-seal">
    <svg viewBox="0 0 76 76" role="img" aria-label="Compatible ATS">
      <defs>
        <radialGradient id="ats-seal-face" cx=".34" cy=".26" r=".95"><stop offset="0" stopColor="#6EE79A" /><stop offset=".42" stopColor="#1FA653" /><stop offset="1" stopColor="#0C6B31" /></radialGradient>
        <linearGradient id="ats-seal-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0C6B31" /><stop offset="1" stopColor="#7DEBA5" /></linearGradient>
      </defs>
      <polygon points={NOTCHES} fill="url(#ats-seal-face)" />
      <circle cx="38" cy="38" r="27" fill="#138743" stroke="url(#ats-seal-rim)" strokeWidth="2.4" />
      <path className="ats-seal-check" d="M28.6 29l6.2 6 12.8-14" fill="none" stroke="#fff" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
      <text x="38.4" y="55.4" textAnchor="middle" fill="#fff" fontSize="15.5" fontWeight="800" letterSpacing=".5" translate="no">ATS</text>
    </svg>
    <span className="ats-seal-shine" aria-hidden="true" />
  </span>
)
