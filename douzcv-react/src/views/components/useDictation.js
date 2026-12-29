import { useEffect, useRef, useState } from 'react'
import { writeDownVoice } from '../../controllers/tellCvController'
import { canRecord, recordVoice } from '../../controllers/voiceRecorder'
import { guideSounds } from '../../models/guideSounds'
import { useLangue } from '../../models/langue'
import { readSpeech } from '../../models/tellCv'

const Recognition = typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition
const TYPE_INSTEAD = 'écrivez, ou touchez le micro de votre clavier.'
const BLOCKED = `Le micro est bloqué. Autorisez-le dans les réglages de votre navigateur. Sinon, ${TYPE_INSTEAD}`
const NO_MIC = `Aucun micro trouvé sur cet appareil : ${TYPE_INSTEAD}`
const BROKEN = `La dictée ne marche pas ici pour le moment : ${TYPE_INSTEAD}`
const ERRORS = { 'not-allowed': BLOCKED, NotAllowedError: BLOCKED, 'audio-capture': NO_MIC, NotFoundError: NO_MIC }
const SILENT = 'Je n’entends plus rien. Touchez le micro pour reprendre.'
const NOTHING = 'Je n’ai rien entendu. Rapprochez-vous du micro et réessayez.'
const MAX_SECONDS = 5 * 60
const MIN_BYTES = 1500 // micro touché deux fois de suite : rien à écouter
// Dictée du navigateur : elle coupe à chaque silence, on la relance, sauf après trois silences de suite.
const MAX_SILENCES = 3
const LAST_WORD_MS = 800

const join = (...texts) => texts.map((text) => text.trim()).filter(Boolean).join(' ')

/**
 * La voix devient du texte. start(base, onText, context) : onText reçoit `base` suivi de ce qui a été dit.
 *  - records : la voix est enregistrée, puis l'IA l'écoute et l'écrit quand on coupe (context : voir buildTranscribePrompt).
 *  - sinon, ou si l'IA est en panne : la dictée du navigateur, moins juste.
 * stop() rend le texte complet, ou null (rien entendu, panne, discard). retry : renvoie la voix gardée après une panne.
 */
export default function useDictation() {
  const langue = useLangue()
  const session = useRef(null) // écoute en cours : { finish, cancel } ; null = arrêtée
  const meter = useRef(null) // bouton du micro : --voix y suit la force de la voix
  const [listening, setListening] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [browserOnly, setBrowserOnly] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(null)
  const records = canRecord() && !browserOnly

  // discard : oublie ce qui vient d'être dit (question passée).
  const stop = async ({ discard = false } = {}) => {
    const current = session.current
    if (!current) return null
    session.current = null
    setListening(false)
    guideSounds.micOff()
    if (!discard) return current.finish()
    current.cancel()
    return null
  }

  const fail = (current, message) => {
    if (session.current !== current) return
    session.current = null
    guideSounds.micOff()
    setListening(false)
    setError(message)
  }

  useEffect(() => () => { session.current?.cancel(); session.current = null }, [])

  useEffect(() => {
    if (!listening) return undefined
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [listening])

  const transcribe = async (voice, base, onText, context) => {
    setError('')
    setRetry(null)
    if (voice.size < MIN_BYTES) { setError(NOTHING); return null }
    setTranscribing(true)
    try {
      const said = await writeDownVoice(voice, context)
      if (!said) { setError(NOTHING); return null }
      const text = join(base, said)
      onText(text)
      setBrowserOnly(false)
      return text
    } catch (transcribeError) {
      setError(transcribeError.message)
      setRetry(() => () => transcribe(voice, base, onText, context))
      setBrowserOnly(Boolean(Recognition)) // la prochaine fois, sans l'IA
      return null
    } finally {
      setTranscribing(false)
    }
  }

  const listenWithAi = (base, onText, context) => {
    const recording = recordVoice({
      onLevel: (level) => meter.current?.style.setProperty('--voix', level.toFixed(2)),
      onEnd: () => { if (session.current === current) stop() }
    })
    const current = {
      cancel: () => { recording.then((recorder) => recorder.stop(), () => {}) },
      // Micro coupé avant même d'être autorisé : l'enregistrement s'arrête dès qu'il s'ouvre.
      finish: () => recording.then((recorder) => recorder.stop()).then((voice) => transcribe(voice, base, onText, context), () => null)
    }
    recording.catch((recordError) => fail(current, ERRORS[recordError.name] || BROKEN))
    return current
  }

  const listenWithBrowser = (base, onText) => {
    let text = base.trim()
    let silences = 0
    let recognition = null
    const current = {
      cancel: () => recognition.abort(),
      finish: () => new Promise((resolve) => {
        // Le dernier mot arrive souvent juste après l'arrêt.
        recognition.onend = () => resolve(text)
        window.setTimeout(() => resolve(text), LAST_WORD_MS)
        recognition.stop()
      })
    }
    const listen = () => {
      const before = text
      let heard = false
      recognition = new Recognition()
      recognition.lang = langue === 'en' ? 'en-US' : 'fr-FR'
      recognition.continuous = true
      recognition.interimResults = true
      recognition.onresult = (event) => {
        if (session.current && session.current !== current) return
        heard = true
        text = join(before, readSpeech(event.results))
        onText(text)
      }
      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return
        // Il marchait il y a un instant : c'est la relance qui est refusée (iPhone), pas le micro.
        fail(current, text !== base.trim() ? SILENT : ERRORS[event.error] || BROKEN)
      }
      recognition.onend = () => {
        if (session.current !== current) return
        silences = heard ? 0 : silences + 1
        if (silences >= MAX_SILENCES) fail(current, SILENT)
        else listen()
      }
      try { recognition.start() } catch { window.setTimeout(() => fail(current, BROKEN)) }
    }
    listen()
    return current
  }

  const start = (base, onText, context) => {
    session.current?.cancel()
    setError('')
    setRetry(null)
    setSeconds(0)
    setListening(true)
    guideSounds.micOn()
    session.current = records ? listenWithAi(base, onText, context) : listenWithBrowser(base, onText)
  }

  // Cinq minutes suffisent à raconter un parcours : au-delà, le micro a sans doute été oublié.
  useEffect(() => { if (seconds >= MAX_SECONDS) stop() })

  return { supported: records || Boolean(Recognition), records, meter, listening, transcribing, seconds, error, retry, start, stop }
}
