// Enregistre la voix au micro, en petit fichier (environ 180 Ko la minute : la connexion est souvent lente).
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'] // Android et ordinateur, iPhone, Firefox
const BITS_PER_SECOND = 24000
const MAX_BYTES = 2_800_000 // le serveur refuse au-delà de 3 Mo
const METER_MS = 80

const recordingType = () => window.MediaRecorder && TYPES.find((type) => window.MediaRecorder.isTypeSupported(type))

export const canRecord = () => typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia && recordingType())

// Force de la voix, de 0 à 1 : le micro à l'écran réagit, la personne voit qu'on l'entend.
function watchLevel(stream, onLevel) {
  try {
    const context = new (window.AudioContext || window.webkitAudioContext)()
    const analyser = context.createAnalyser()
    const wave = new Uint8Array(analyser.fftSize)
    context.createMediaStreamSource(stream).connect(analyser)
    const timer = window.setInterval(() => {
      analyser.getByteTimeDomainData(wave)
      const power = wave.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / wave.length
      onLevel(Math.min(1, Math.sqrt(power) * 6))
    }, METER_MS)
    return () => { window.clearInterval(timer); context.close().catch(() => {}) }
  } catch {
    return () => {} // simple décor : l'enregistrement marche sans
  }
}

/**
 * Ouvre le micro (le navigateur demande l'autorisation) et enregistre jusqu'à stop(), qui rend le fichier.
 * onEnd : l'enregistrement s'arrête de lui-même (appel reçu, micro débranché, fichier trop gros).
 * @returns {Promise<{ stop: () => Promise<Blob> }>}
 */
export async function recordVoice({ onLevel, onEnd }) {
  // Sans echoCancellation : avec, Android passe en « mode appel » et le son de l'application devient très faible.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } })
  const mimeType = recordingType()
  const recorder = new window.MediaRecorder(stream, { mimeType, audioBitsPerSecond: BITS_PER_SECOND })
  const stopMeter = watchLevel(stream, onLevel)
  const pieces = []
  let size = 0
  recorder.ondataavailable = ({ data }) => {
    pieces.push(data)
    size += data.size
    if (size > MAX_BYTES) onEnd()
  }
  recorder.onstop = onEnd
  recorder.start(1000)

  return {
    stop: () => new Promise((resolve) => {
      const finish = () => {
        stopMeter()
        stream.getTracks().forEach((track) => track.stop())
        resolve(new Blob(pieces, { type: mimeType.split(';')[0] }))
      }
      if (recorder.state === 'inactive') { finish(); return }
      recorder.onstop = finish
      recorder.stop()
    })
  }
}
