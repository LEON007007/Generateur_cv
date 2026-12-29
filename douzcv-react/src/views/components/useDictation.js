import { useEffect, useRef, useState } from 'react'
import { guideSounds } from '../../models/guideSounds'
import { useLangue } from '../../models/langue'
import { readSpeech } from '../../models/tellCv'

const Recognition = typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition
const TYPE_INSTEAD = 'écrivez, ou touchez le micro de votre clavier.'
const ERRORS = {
  'not-allowed': `Le micro est bloqué. Autorisez-le dans les réglages de votre navigateur. Sinon, ${TYPE_INSTEAD}`,
  'audio-capture': `Aucun micro trouvé sur cet appareil : ${TYPE_INSTEAD}`,
  other: `La dictée ne marche pas ici pour le moment : ${TYPE_INSTEAD}`
}
// Le navigateur coupe l'écoute à chaque silence : on la relance, sauf après trois silences de suite.
const MAX_SILENCES = 3
const SILENT = 'Je n’entends plus rien. Touchez le micro pour reprendre.'

/**
 * Dictée du navigateur. start(base, onText) : onText reçoit `base` suivi de tout ce qui a été dit.
 * Sans dictée (Firefox, certaines applications installées sur iPhone), supported vaut false ou error l'explique : on écrit.
 */
export default function useDictation() {
  const langue = useLangue()
  const session = useRef(null) // écoute en cours ; null = arrêtée
  const [listening, setListening] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')

  // discard : oublie aussi le dernier mot, encore en route (question passée).
  const stop = ({ discard = false } = {}) => {
    if (session.current) guideSounds.micOff()
    session.current?.recognition?.[discard ? 'abort' : 'stop']()
    session.current = null
    setListening(false)
  }

  useEffect(() => () => { session.current?.recognition?.abort(); session.current = null }, [])

  useEffect(() => {
    if (!listening) return undefined
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [listening])

  const start = (base, onText) => {
    const current = { text: base.trim(), silences: 0, recognition: null }
    const fail = (message) => {
      if (session.current !== current) return
      session.current = null
      guideSounds.micOff()
      setListening(false)
      setError(message)
    }
    const listen = () => {
      const recognition = new Recognition()
      const before = current.text
      let heard = false
      recognition.lang = langue === 'en' ? 'en-US' : 'fr-FR'
      recognition.continuous = true
      recognition.interimResults = true
      recognition.onresult = (event) => {
        // Le dernier mot arrive souvent juste après l'arrêt : on le garde, sauf si une autre écoute a commencé.
        if (session.current && session.current !== current) return
        heard = true
        current.text = [before, readSpeech(event.results)].filter(Boolean).join(' ')
        onText(current.text)
      }
      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return
        // Il marchait il y a un instant : c'est la relance qui est refusée (iPhone), pas le micro.
        fail(current.text !== base.trim() ? SILENT : ERRORS[event.error] || ERRORS.other)
      }
      recognition.onend = () => {
        if (session.current !== current) return
        current.silences = heard ? 0 : current.silences + 1
        if (current.silences >= MAX_SILENCES) fail(SILENT)
        else listen()
      }
      current.recognition = recognition
      try { recognition.start() } catch { fail(ERRORS.other) }
    }
    session.current?.recognition?.abort()
    session.current = current
    setError('')
    setSeconds(0)
    setListening(true)
    guideSounds.micOn()
    listen()
  }

  return { supported: Boolean(Recognition), listening, seconds, error, start, stop }
}
