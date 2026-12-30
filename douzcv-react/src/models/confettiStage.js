import { createConfetti } from './confetti'

/**
 * Le canvas de la fête et son peintre. Le dessin se fait dans un fil à part : l'application peut enregistrer le compte
 * ou ouvrir le guide sans qu'un seul papier ne s'arrête. Ancien navigateur : même dessin, dans la page.
 */
export function openStage() {
  const canvas = document.createElement('canvas')
  const stage = { canvas, onEmpty: null }
  const onEmpty = () => stage.onEmpty?.()
  let send
  let close
  if (canvas.transferControlToOffscreen && window.Worker) {
    const worker = new Worker(new URL('./confettiWorker.js', import.meta.url), { type: 'module' })
    const surface = canvas.transferControlToOffscreen()
    worker.postMessage(['open', surface], [surface])
    worker.onmessage = onEmpty
    send = (...call) => worker.postMessage(call)
    close = () => worker.terminate()
  } else {
    const confetti = createConfetti(canvas, onEmpty)
    send = (name, ...args) => confetti[name](...args)
    close = confetti.stop
  }
  const resize = () => send('resize', window.innerWidth, window.innerHeight, window.devicePixelRatio)
  resize()
  window.addEventListener('resize', resize)
  return Object.assign(stage, {
    start: () => send('start'),
    fire: (x, y, direction) => send('fire', x, y, direction),
    dry: () => send('dry'),
    close() {
      window.removeEventListener('resize', resize)
      close()
      canvas.remove()
    }
  })
}
