/**
 * Mesures et couleurs partagées par l'export Word (docxExportController) et les mises en page
 * des modèles (docxTemplateLayouts). La feuille de l'application fait 794 px de large, comme une page A4.
 */
export const PAGE = { width: 11906, height: 16838, margin: 1134 } // en twips (1/20 de point) ; marge = 2 cm (76 px)
export const px = (value) => Math.round(value * 15) // px CSS → twips
export const halfPoints = (value) => Math.round(value * 1.5) // px CSS → demi-points (taille de police)
export const eighths = (value) => Math.max(2, Math.round(value * 6)) // épaisseur en px → 1/8 de point

export const SERIF = 'Georgia'
export const MONO = 'Consolas'

// Polices présentes partout (Windows, Mac, LibreOffice, Google Docs) proches de celles de l'application.
export const WORD_FONTS = {
  Poppins: 'Poppins', Inter: 'Poppins', 'Source Sans 3': 'Arial', Lato: 'Arial', 'Plus Jakarta Sans': 'Arial', 'DM Sans': 'Arial',
  Lora: SERIF, 'Playfair Display': SERIF, Merriweather: SERIF
}

export function hex(color, fallback = '1B3041') {
  const value = String(color || '').replace('#', '').trim()
  if (/^[0-9a-f]{6}$/i.test(value)) return value.toUpperCase()
  if (/^[0-9a-f]{3}$/i.test(value)) return value.split('').map((c) => c + c).join('').toUpperCase()
  return fallback
}

/** Mélange de deux couleurs : t = 0 → a, t = 1 → b. */
export function mix(a, b, t) {
  const ca = hex(a).match(/../g).map((part) => parseInt(part, 16))
  const cb = hex(b).match(/../g).map((part) => parseInt(part, 16))
  return ca.map((value, index) => Math.round(value * (1 - t) + cb[index] * t).toString(16).padStart(2, '0')).join('').toUpperCase()
}

/** Couleur posée en transparence (alpha) sur du blanc, comme `${accent}20` dans les modèles. */
export const tint = (color, alpha) => mix('FFFFFF', color, alpha)

export const filled = (value) => typeof value === 'string' ? value.trim() !== '' : value != null && value !== false
