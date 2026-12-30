// Ouvre le micro. La voix part en direct (onSound, voir liveVoice.js) et s'enregistre aussi en morceaux coupés aux silences,
// pour ne rien perdre si l'écoute en direct s'arrête.
// Environ 180 Ko la minute : la connexion est souvent lente.
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'] // Android et ordinateur, iPhone, Firefox
const BITS_PER_SECOND = 24000
const METER_MS = 80
export const VOICE = 0.08 // en dessous, personne n'a parlé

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

// Force de la voix, de 0 à 1 : le micro à l'écran réagit, la personne voit qu'on l'entend. Avec onSound, le son part aussi en paquets PCM.
function openMeter(stream, rate, onSound) {
  try {
    const context = new (window.AudioContext || window.webkitAudioContext)(onSound && { sampleRate: rate })
    const analyser = context.createAnalyser()
    analyser.fftSize = 1024
    const wave = new Uint8Array(analyser.fftSize)
    const source = context.createMediaStreamSource(stream) // Firefox refuse un autre débit que celui du micro
    source.connect(analyser)
    if (onSound) {
      context.audioWorklet.addModule('/voix-direct.js').then(() => {
        const tap = new AudioWorkletNode(context, 'voix-direct')
        tap.port.onmessage = ({ data }) => onSound(data)
        source.connect(tap).connect(context.destination) // muet : sans sortie, certains navigateurs ne le font pas tourner
      }).catch((error) => console.warn('[voix]', error.message))
    }
    return {
      read: () => {
        analyser.getByteTimeDomainData(wave)
        const power = wave.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / wave.length
        return Math.min(1, Math.sqrt(power) * 6)
      },
      close: () => context.close().catch(() => {})
    }
  } catch {
    if (onSound) return openMeter(stream)
    return { read: () => 0, close: () => {} } // l'enregistrement marche sans : il est coupé à la durée
  }
}

// Tout l'enregistrement d'une traite : l'IA le relit à la fin, avec toutes les phrases sous les yeux. stop() : null si l'appareil n'enregistre pas deux fois.
function recordAll(stream, mimeType) {
  try {
    const recorder = new window.MediaRecorder(stream, { mimeType, audioBitsPerSecond: BITS_PER_SECOND })
    const data = []
    recorder.ondataavailable = (event) => data.push(event.data)
    const done = new Promise((resolve) => { recorder.onstop = () => resolve(new Blob(data, { type: mimeType.split(';')[0] })) })
    recorder.start(1000)
    return { stop: () => { if (recorder.state !== 'inactive') recorder.stop(); return done } }
  } catch {
    return { stop: () => null }
  }
}

/**
 * Ouvre le micro (le navigateur demande l'autorisation) et enregistre jusqu'à stop().
 * onPiece : un morceau de voix est prêt, dans l'ordre ; le dernier arrive avant la fin de stop().
 * onEnd : l'enregistrement s'arrête de lui-même (appel reçu, micro débranché).
 * restart() : le morceau en cours est déjà écrit, on l'oublie et on repart d'ici.
 * stop() rend tout l'enregistrement, ou null.
 * @returns {Promise<{ stop: () => Promise<Blob | null>, restart: () => void }>}
 */
export async function recordVoice({ onLevel, onPiece, onEnd, rate, onSound }) {
  // Sans echoCancellation : avec, Android passe en « mode appel » et le son de l'application devient très faible.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } })
  const mimeType = recordingType()
  const meter = openMeter(stream, rate, onSound)
  const all = recordAll(stream, mimeType)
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
        if (!current.isWritten && (current.spoke || !everSpoke)) onPiece(new Blob(data, { type: mimeType.split(';')[0] }))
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
    restart: () => {
      if (!piece || piece.recorder.state === 'inactive') return
      piece.isWritten = true
      piece.recorder.stop()
      record()
    },
    stop: () => {
      window.clearInterval(timer)
      const last = piece
      piece = null
      if (last.recorder.state !== 'inactive') last.recorder.stop()
      const whole = all.stop()
      return last.done.then(() => {
        meter.close()
        stream.getTracks().forEach((track) => track.stop())
        return whole
      })
    }
  }
}
