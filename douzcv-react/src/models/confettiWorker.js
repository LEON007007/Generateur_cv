import { createConfetti } from './confetti.js'

// Reçoit [nom, ...arguments] de confettiStage.js.
let confetti = null
globalThis.onmessage = ({ data: [name, ...args] }) => {
  if (name === 'open') confetti = createConfetti(args[0], () => globalThis.postMessage('empty'))
  else confetti[name](...args)
}
