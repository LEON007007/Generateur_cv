/**
 * Pagination A4 du CV (aperçu ET export PDF).
 *
 * Le CV est rendu comme une seule feuille de 794 px de large. Pour qu'aucune ligne ne soit
 * coupée entre deux pages, chaque bloc qui déborderait sur la marge du bas (ou sur la page
 * suivante) est repoussé en haut de la page suivante, avec la même marge que la page 1.
 * Les décalages sont posés en `margin-top` dans le DOM : le clone exporté en PDF les reprend,
 * donc l'aperçu et le fichier téléchargé ont exactement les mêmes sauts de page.
 */

export const A4_WIDTH = 794
export const A4_HEIGHT = 1123

// Au-delà de cette hauteur, un bloc est parcouru pour trouver des morceaux plus petits.
const ATOMIC_MAX_HEIGHT = 180
// Un titre de section ne doit pas rester seul en bas de page : on réserve de la place pour la suite.
const KEEP_WITH_NEXT = 48
const SKIPPED_DISPLAYS = new Set(['none', 'inline', 'contents', 'table-cell'])

const isHeading = (element) => /^H[1-6]$/.test(element.tagName)

function hasBlockChildren(element) {
  for (const child of element.children) {
    const display = getComputedStyle(child).display
    if (!SKIPPED_DISPLAYS.has(display) && display !== 'inline-block' && display !== 'inline-flex') return true
  }
  return false
}

/** Retire les décalages posés par un calcul précédent. */
export function resetPagination(container) {
  container.querySelectorAll('[data-pb-shift]').forEach((element) => {
    element.style.marginTop = element.dataset.pbOrig || ''
    delete element.dataset.pbShift
    delete element.dataset.pbOrig
  })
}

/**
 * Calcule les sauts de page et repousse les blocs coupés.
 * @param {HTMLElement} container feuille A4 (.cv-preview-container), 794 px de large
 * @returns {number} nombre de pages A4
 */
export function paginate(container) {
  if (!container) return 1
  resetPagination(container)
  // Hauteur de remplissage des modèles à colonne colorée : neutralisée pendant la mesure.
  container.style.setProperty('--cv-fill-height', 'auto')

  const styles = getComputedStyle(container)
  const marginTop = parseFloat(styles.paddingTop) || 40
  const marginBottom = parseFloat(styles.paddingBottom) || 40
  const usableHeight = A4_HEIGHT - marginTop - marginBottom
  // L'aperçu peut être mis à l'échelle (zoom, mobile) : on mesure en pixels « A4 ».
  const scale = container.getBoundingClientRect().width / container.offsetWidth || 1
  const topOf = (element) => (element.getBoundingClientRect().top - container.getBoundingClientRect().top) / scale
  const heightOf = (element) => element.getBoundingClientRect().height / scale

  const shiftTo = (element, target) => {
    const original = element.style.marginTop
    const current = parseFloat(getComputedStyle(element).marginTop) || 0
    element.dataset.pbShift = '1'
    element.dataset.pbOrig = original
    element.style.marginTop = `${current + (target - topOf(element))}px`
    // Fusion de marges avec le parent : on corrige l'écart restant.
    const gap = target - topOf(element)
    if (gap > 0.5) element.style.marginTop = `${parseFloat(element.style.marginTop) + gap}px`
  }

  const walk = (parent) => {
    for (const child of parent.children) {
      const { display, position } = getComputedStyle(child)
      if (SKIPPED_DISPLAYS.has(display) || position === 'absolute' || position === 'fixed') continue

      const height = heightOf(child)
      if (height === 0) continue
      const top = topOf(child)
      const page = Math.floor(top / A4_HEIGHT)
      const pageTop = page * A4_HEIGHT
      const limit = pageTop + A4_HEIGHT - marginBottom
      const bottom = top + height + (isHeading(child) ? KEEP_WITH_NEXT : 0)
      const atomic = height <= ATOMIC_MAX_HEIGHT || !hasBlockChildren(child)

      // Bloc qui commence dans la marge du haut d'une page suivante.
      if (page >= 1 && top < pageTop + marginTop) {
        if (atomic) shiftTo(child, pageTop + marginTop)
        else walk(child)
        continue
      }
      if (bottom <= limit) continue

      if (atomic) {
        // Trop grand pour une page : on le laisse couler (cas extrême).
        if (height <= usableHeight) shiftTo(child, pageTop + A4_HEIGHT + marginTop)
      } else {
        walk(child)
      }
    }
  }

  walk(container)

  // Bas du contenu réel (sans la hauteur minimale de la feuille).
  let contentBottom = 0
  for (const child of container.children) {
    const { display, position } = getComputedStyle(child)
    if (display === 'none' || position === 'absolute' || position === 'fixed') continue
    contentBottom = Math.max(contentBottom, topOf(child) + heightOf(child))
  }
  const pages = Math.max(1, Math.ceil((contentBottom + marginBottom - 1) / A4_HEIGHT))
  container.style.setProperty('--cv-fill-height', `${pages * A4_HEIGHT - marginTop - marginBottom}px`)
  return pages
}
