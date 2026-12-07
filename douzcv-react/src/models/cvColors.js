/**
 * Couleurs lisibles pour les modèles de CV.
 * La couleur d'accent est choisie par l'utilisateur : claire (corail, jaune…) ou très sombre
 * (charbon, bleu nuit). Sans précaution, un titre en couleur claire disparaît sur la feuille
 * blanche, et un texte blanc devient illisible sur un bandeau clair. Ces fonctions gardent la
 * teinte choisie mais l'assombrissent (ou l'éclaircissent) juste assez pour atteindre le
 * contraste recommandé pour la lecture (4,5:1, norme WCAG AA).
 */

const WHITE = '#FFFFFF'
const READABLE = 4.5

function toRgb(color) {
  let value = String(color || '').replace('#', '').trim()
  if (/^[0-9a-f]{3}$/i.test(value)) value = value.split('').map((c) => c + c).join('')
  if (!/^[0-9a-f]{6}$/i.test(value)) return [27, 48, 65] // #1B3041, couleur par défaut de douzCv
  return value.match(/../g).map((part) => parseInt(part, 16))
}

function toHex(rgb) {
  return `#${rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

function luminance(color) {
  const [r, g, b] = toRgb(color).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Rapport de contraste entre deux couleurs (1 = identiques, 21 = noir sur blanc). */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function mixRgb(color, target, t) {
  const from = toRgb(color)
  const to = toRgb(target)
  return toHex(from.map((c, i) => c + (to[i] - c) * t))
}

/** Rapproche la couleur du noir ou du blanc, par petits pas, jusqu'au contraste voulu sur le fond. */
function pushAway(color, background, ratio) {
  if (contrast(color, background) >= ratio) return toHex(toRgb(color))
  const target = luminance(background) > 0.18 ? '#000000' : WHITE
  for (let t = 0.05; t < 1; t += 0.05) {
    const candidate = mixRgb(color, target, t)
    if (contrast(candidate, background) >= ratio) return candidate
  }
  return target
}

/** Couleur d'accent pour un texte (titre, entreprise, icône) posé sur `background` (blanc par défaut). */
export function inkOn(color, background = WHITE, ratio = READABLE) {
  return pushAway(color, background, ratio)
}

/** Couleur d'accent pour un fond (bandeau, colonne) qui porte du texte blanc. */
export function fillForWhiteText(color, ratio = READABLE) {
  return pushAway(color, WHITE, ratio)
}
