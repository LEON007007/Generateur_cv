import { getSessionToken } from './geminiController'
import { VOICE } from './voiceRecorder'

// L'IA de Google écrit la voix pendant que la personne parle. Le son va directement chez Google, avec un jeton à usage unique
// demandé à notre serveur. Une session coupée (service saturé) est rouverte avec toute la phrase en cours. Si rien n'y fait,
// onFail : les morceaux enregistrés prennent le relais (useDictation).
const LIVE_URL = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token='
const OPEN_MS = 7000
const MAX_SESSIONS = 3
const MUTE_MS = 6000 // la personne parle depuis ce temps et rien ne s'écrit
const LATE_SECONDS = 5 // voix qui attend de partir : la connexion ne suit pas
const LAST_WORDS_MS = 4000
const NOTHING_LEFT_MS = 700
const METER_MS = 80

const SLOW_PAUSE_MS = 3 * 60 * 1000
export const LIVE_RATE = 16000 // moins, et un mot sur deux est faux dans le bruit (mesuré)

let slowUntil = 0 // connexion trop lente : les morceaux enregistrés, dix fois plus légers, passent mieux pendant un moment

const toBase64 = (packet) => btoa(String.fromCharCode(...new Uint8Array(packet.buffer)))

async function askVoice(name) {
  const token = await getSessionToken()
  const response = await fetch('/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ live: true, name })
  })
  if (!response.ok) throw new Error(`Écoute en direct refusée (${response.status}).`)
  return response.json()
}

/**
 * onWords(texte) : la phrase en cours, réécrite en entier à chaque mot. onSentence(texte) : la même, définitive.
 * @returns {{ send, listen, finish, close }} send(paquet PCM), listen(force de la voix), finish() : attend les derniers mots.
 */
export function openLiveVoice({ name, onWords, onSentence, onFail }) {
  let socket = null
  let opening = 0
  let sessions = 0
  let isOpen = false
  let isCatchingUp = false // la voix gardée part d'un coup : la file d'attente est normale
  let packets = [] // la phrase en cours, tant qu'elle n'est pas définitive
  let shown = '' // sa dernière version à l'écran
  let isOver = false
  let isPending = false // une phrase est commencée, pas encore définitive
  let unanswered = 0
  let finished = null

  const close = () => {
    isOver = true
    window.clearTimeout(opening)
    socket?.close()
    finished?.()
  }
  const fail = (reason) => {
    if (isOver) return
    console.warn('[voix] Écoute en direct arrêtée :', reason)
    close()
    onFail()
  }

  const post = (realtimeInput) => socket.send(JSON.stringify({ realtimeInput }))
  const postSound = (packet) => post({ audio: { data: toBase64(packet), mimeType: `audio/pcm;rate=${LIVE_RATE}` } })
  const send = (packet) => {
    if (isOver) return
    packets.push(packet)
    if (!isOpen) return
    if (!socket.bufferedAmount) isCatchingUp = false
    // Base64 : 4 octets envoyés pour 3 octets de son, sur 16 bits.
    if (!isCatchingUp && socket.bufferedAmount > (LATE_SECONDS * LIVE_RATE * 2 * 4) / 3) {
      slowUntil = Date.now() + SLOW_PAUSE_MS
      fail('connexion trop lente')
      return
    }
    postSound(packet)
  }

  const read = ({ setupComplete, serverContent }) => {
    if (setupComplete) {
      window.clearTimeout(opening)
      isOpen = isCatchingUp = true
      packets.forEach(postSound)
    }
    const { interimInputTranscription: words, inputTranscription: sentence } = serverContent || {}
    if (words?.text) {
      unanswered = 0
      isPending = true
      // Session rouverte : la phrase est réécoutée depuis son début, rien ne disparaît de l'écran en attendant.
      if (sessions === 1 || words.text.length >= shown.length) { shown = words.text; onWords(shown) }
    }
    if (sentence) {
      unanswered = 0
      isPending = false
      packets = []
      shown = ''
      onSentence(sentence.text || '')
      finished?.()
    }
  }

  const connect = () => {
    sessions += 1
    const session = sessions
    const lost = (reason) => {
      if (isOver || session !== sessions) return
      if (session === MAX_SESSIONS) { fail(reason); return }
      console.warn('[voix] Session rouverte :', reason)
      window.clearTimeout(opening)
      isOpen = false
      unanswered = 0
      connect()
    }
    opening = window.setTimeout(lost, OPEN_MS, 'trop longue à ouvrir')
    askVoice(name).then(({ token, setup }) => {
      if (isOver || session !== sessions) return
      socket = new WebSocket(LIVE_URL + encodeURIComponent(token))
      socket.binaryType = 'arraybuffer'
      socket.onopen = ({ target }) => target.send(JSON.stringify({ setup }))
      socket.onmessage = ({ data }) => { if (!isOver && session === sessions) read(JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data))) }
      socket.onclose = ({ code, reason }) => lost(`${code} ${reason}`)
    }).catch((error) => lost(error.message))
  }
  if (Date.now() < slowUntil) queueMicrotask(() => fail('connexion trop lente'))
  else connect()

  return {
    send,
    close,
    listen: (level) => {
      if (level >= VOICE && isOpen) unanswered += METER_MS
      if (unanswered > MUTE_MS) fail('aucune réponse')
    },
    finish: async () => {
      if (isOver) return
      if (!isOpen) { fail('coupée avant de s’ouvrir'); return }
      post({ audioStreamEnd: true })
      await new Promise((resolve) => {
        finished = resolve
        window.setTimeout(resolve, isPending ? LAST_WORDS_MS : NOTHING_LEFT_MS)
      })
      close()
    }
  }
}
