// Enregistre la voix au micro, en petits morceaux coupés aux silences : l'IA les écrit pendant que la personne parle.
// Environ 180 Ko la minute : la connexion est souvent lente.
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'] // Android et ordinateur, iPhone, Firefox
const BITS_PER_SECOND = 24000
const METER_MS = 80
const VOICE = 0.08 // en dessous, personne n'a parlé

const recordingType = () => window.MediaRecorder && TYPES.find((type) => window.MediaRecorder.isTypeSupported(type))

export const canRecord = () => typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia && recordingType())

/**
 * Faut-il couper ici ? elapsed : durée du morceau, quiet : durée du silence en cours (ms).
 * Un vrai silence après quelques secondes ; plus on attend, plus un petit silence suffit (rue, marché : jamais de calme).
 */
export function isPieceOver(elapsed, quiet) {
  if (elapsed < 6000) return false
  return quiet >= (elapsed < 14000 ? 480 : elapsed < 20000 ? 160 : 0)
}

// Force de la voix, de 0 à 1 : le micro à l'écran réagit, la personne voit qu'on l'entend.
function openMeter(stream) {
  try {
    const context = new (window.AudioContext || window.webkitAudioContext)()
    const analyser = context.createAnalyser()
    const wave = new Uint8Array(analyser.fftSize)
    context.createMediaStreamSource(stream).connect(analyser)
    return {
      read: () => {
        analyser.getByteTimeDomainData(wave)
        const power = wave.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / wave.length
        return Math.min(1, Math.sqrt(power) * 6)
      },
      close: () => context.close().catch(() => {})
    }
  } catch {
    return { read: () => 0, close: () => {} } // l'enregistrement marche sans : il est coupé à la durée
  }
}

/**
 * Ouvre le micro (le navigateur demande l'autorisation) et enregistre jusqu'à stop().
 * onPiece : un morceau de voix est prêt, dans l'ordre ; le dernier arrive avant la fin de stop().
 * onEnd : l'enregistrement s'arrête de lui-même (appel reçu, micro débranché).
 * @returns {Promise<{ stop: () => Promise<void> }>}
 */
export async function recordVoice({ onLevel, onPiece, onEnd }) {
  // Sans echoCancellation : avec, Android passe en « mode appel » et le son de l'application devient très faible.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } })
  const mimeType = recordingType()
  const meter = openMeter(stream)
  let piece = null // morceau en cours : { recorder, done, startedAt, spoke }
  let everSpoke = false
  let peak = 0
  let quiet = 0

  const record = () => {
    const recorder = new window.MediaRecorder(stream, { mimeType, audioBitsPerSecond: BITS_PER_SECOND })
    const data = []
    const current = { recorder, startedAt: Date.now(), spoke: false }
    recorder.ondataavailable = (event) => data.push(event.data)
    current.done = new Promise((resolve) => {
      recorder.onstop = () => {
        // Un morceau sans voix ne part pas, sauf si l'on n'a jamais rien mesuré : la mesure peut être en panne.
        if (current.spoke || !everSpoke) onPiece(new Blob(data, { type: mimeType.split(';')[0] }))
        resolve()
        if (piece === current) onEnd()
      }
    })
    recorder.start(1000)
    piece = current
    quiet = 0
  }

  record()
  const timer = window.setInterval(() => {
    const level = meter.read()
    onLevel(level)
    peak = Math.max(level, peak * 0.995)
    quiet = level < peak * 0.25 ? quiet + METER_MS : 0
    if (level >= VOICE) { piece.spoke = true; everSpoke = true }
    if (piece.recorder.state === 'inactive' || !isPieceOver(Date.now() - piece.startedAt, quiet)) return
    piece.recorder.stop()
    record()
  }, METER_MS)

  return {
    stop: () => {
      window.clearInterval(timer)
      const last = piece
      piece = null
      if (last.recorder.state !== 'inactive') last.recorder.stop()
      return last.done.then(() => {
        meter.close()
        stream.getTracks().forEach((track) => track.stop())
      })
    }
  }
}
