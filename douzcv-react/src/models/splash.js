/**
 * Écran de démarrage (logo animé). Il est écrit dans index.html pour apparaître avant même que
 * l'application soit téléchargée ; ce module fait avancer son anneau puis le retire.
 */
const CLOSE_MS = 620 // fin de l'animation « is-done » (index.html)
const splash = typeof document === 'undefined' ? null : document.getElementById('splash')
let reached = 0
let closing = !splash
let markClosed
/** Promesse tenue quand l'écran de démarrage a disparu (Léon ne parle pas derrière lui). */
export const splashClosed = new Promise((resolve) => { markClosed = resolve })
if (closing) markClosed()

/** Avancement de 0 à 1 ; l'anneau ne recule jamais. */
export function setSplashProgress(value) {
  if (closing || value <= reached) return
  reached = value
  const ring = splash.querySelector('.splash-ring')
  if (!splash.classList.contains('is-live')) {
    // On repart de là où l'animation d'attente est arrivée avant le démarrage de l'application.
    ring.style.strokeDashoffset = getComputedStyle(ring).strokeDashoffset
    splash.classList.add('is-live')
    ring.getBoundingClientRect()
    // Le nom n'apparaît qu'avec sa vraie police (pas de lettres qui changent de forme).
    document.fonts.load('16px Anton').catch(() => {}).then(() => splash.classList.add('has-font'))
  }
  ring.style.strokeDashoffset = 100 - value * 100
  splash.setAttribute('aria-valuenow', Math.round(value * 100))
}

export function closeSplash() {
  if (closing) return
  setSplashProgress(1)
  closing = true
  splash.classList.add('is-done')
  window.setTimeout(() => { splash.remove(); markClosed() }, CLOSE_MS)
}
