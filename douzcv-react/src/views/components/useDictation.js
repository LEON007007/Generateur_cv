import { useEffect, useRef, useState } from 'react'
import { LIVE_RATE, openLiveVoice } from '../../controllers/liveVoice'
import { writeDownVoice } from '../../controllers/tellCvController'
import { canRecord, recordVoice } from '../../controllers/voiceRecorder'
import { guideSounds } from '../../models/guideSounds'
import { useLangue } from '../../models/langue'
import { correctSpoken, followedBy, newSentence, readSpeech, writeLive } from '../../models/tellCv'

const Recognition = typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition
const TYPE_INSTEAD = 'écrivez, ou touchez le micro de votre clavier.'
const BLOCKED = `Le micro est bloqué. Autorisez-le dans les réglages de votre navigateur. Sinon, ${TYPE_INSTEAD}`
const NO_MIC = `Aucun micro trouvé sur cet appareil : ${TYPE_INSTEAD}`
const BROKEN = `La dictée ne marche pas ici pour le moment : ${TYPE_INSTEAD}`
const ERRORS = { 'not-allowed': BLOCKED, NotAllowedError: BLOCKED, 'audio-capture': NO_MIC, NotFoundError: NO_MIC }
const SILENT = 'Je n’entends plus rien. Touchez le micro pour reprendre.'
const NOTHING = 'Je n’ai rien entendu. Rapprochez-vous du micro et réessayez.'
const MAX_SECONDS = 5 * 60
const REREAD_MS = 15000 // relecture plus longue : on garde ce qui est écrit
const MIN_BYTES = 1500 // micro touché deux fois de suite : rien à écouter
// Dictée du navigateur : elle coupe à chaque silence, on la relance, sauf après trois silences de suite.
const MAX_SILENCES = 3
const LAST_WORD_MS = 800
const TYPING_MS = 1000 // la personne corrige : on n'écrit pas sous ses doigts

/**
 * La voix devient du texte, au fur et à mesure, dans un champ que la personne peut corriger en même temps.
 * start(setText, context) : ce qui est dit s'ajoute à la fin du champ qui porte `field` ({...field} sur l'input ou le textarea).
 *  - records : l'IA écrit pendant qu'on parle (liveVoice.js). Si l'écoute en direct s'arrête, elle écrit les morceaux
 *    enregistrés pendant ce temps (context : voir buildTranscribePrompt).
 *    Micro coupé : l'IA relit tout l'enregistrement et corrige, sauf si la personne a déjà corrigé elle-même.
 *  - sinon, ou si l'IA est en panne : la dictée du navigateur, moins juste.
 * stop() rend le texte complet, ou null (rien entendu, panne, discard). quiet : un texte déjà là suffit, même sans voix.
 * retry : renvoie la voix gardée après une panne.
 */
export default function useDictation() {
  const langue = useLangue()
  const session = useRef(null) // écoute en cours : { finish, cancel } ; null = arrêtée
  const meter = useRef(null) // bouton du micro : --voix y suit la force de la voix
  const input = useRef(null)
  const typedAt = useRef(0)
  const [listening, setListening] = useState(false)
  const [opening, setOpening] = useState(false) // le micro s'ouvre : ce qui est dit maintenant serait perdu
  const [writing, setWriting] = useState(false) // un morceau de voix est en train de s'écrire
  const [transcribing, setTranscribing] = useState(false) // micro coupé, la fin s'écrit
  const [browserOnly, setBrowserOnly] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(null)
  const records = canRecord() && !browserOnly

  // discard : oublie ce qui vient d'être dit (question passée).
  const stop = async ({ discard = false, quiet = false } = {}) => {
    const current = session.current
    if (!current) return null
    session.current = null
    setListening(false)
    guideSounds.micOff()
    if (!discard) return current.finish(quiet)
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

  // Change le texte sans déplacer le curseur : la personne corrige peut-être plus haut.
  const write = (setText, update) => {
    const element = input.current
    if (!element) { setText(update); return } // fenêtre fermée : le texte, lui, est gardé
    const { selectionStart, selectionEnd, scrollTop } = element
    element.value = update(element.value)
    if (document.activeElement === element) {
      element.setSelectionRange(selectionStart, selectionEnd)
      element.scrollTop = scrollTop
    } else element.scrollTop = element.scrollHeight
    setText(element.value)
  }

  const listenWithAi = (setText, context) => {
    const before = input.current?.value ?? ''
    const startedAt = Date.now()
    const pieces = [] // enregistré, pas encore écrit : rien n'est perdu si la connexion coupe
    let heard = false
    let cancelled = false
    let sending = null
    let sentence = newSentence()
    let spoken = '' // la même phrase, écrite à partir des morceaux enregistrés
    const said = [] // pas encore à l'écran : { text, isEnd }
    let showing = 0

    // Écrit ce qui est entendu, dès que la personne ne tape plus.
    const show = () => {
      window.clearTimeout(showing)
      if (cancelled) return
      if (Date.now() - typedAt.current < TYPING_MS) { showing = window.setTimeout(show, 200); return }
      for (const { text, isEnd } of said.splice(0)) {
        write(setText, (value) => writeLive(value, sentence, text))
        if (sentence.words.length) heard = true
        if (isEnd) sentence = newSentence()
      }
    }
    const live = openLiveVoice({
      name: context.name,
      onWords: (text) => {
        setWriting(true)
        if (said.length && !said.at(-1).isEnd) said.pop() // seule la dernière version compte
        said.push({ text })
        show()
      },
      onSentence: (text) => {
        setWriting(false)
        said.push({ text: text || sentence.words.join(' '), isEnd: true })
        show()
        // Cette phrase est écrite : son enregistrement ne sert plus.
        pieces.length = 0
        recording.then((recorder) => recorder.restart(), () => {})
      },
      onFail: () => { isLive = false; setWriting(false); send().catch(() => {}) }
    })
    let isLive = true

    const writePieces = async () => {
      setWriting(true)
      try {
        while (pieces.length) {
          const text = await writeDownVoice(pieces[0], { ...context, before: followedBy(sentence.before ?? input.current?.value ?? '', spoken) })
          if (cancelled) return
          pieces.shift()
          spoken = followedBy(spoken, text)
          // Le direct en avait déjà écrit plus : on attend d'avoir rattrapé, rien ne disparaît de l'écran.
          if (spoken && (!pieces.length || spoken.length > sentence.shown.length)) { said.push({ text: spoken }); show() }
        }
      } finally {
        setWriting(false)
      }
    }
    // Un envoi à la fois, dans l'ordre. Pendant l'écoute, un échec est retenté avec le morceau suivant.
    const send = () => {
      sending ??= writePieces().finally(() => { sending = null })
      return sending
    }

    // Dans le bruit, deux à trois fois moins de mots faux que le direct (mesuré).
    const correct = async (whole) => {
      const text = input.current?.value
      if (!whole || !text) return
      const said = await Promise.race([
        writeDownVoice(whole, { ...context, before, reread: true }).catch((rereadError) => { console.warn('[voix] Relecture :', rereadError.message) }),
        new Promise((resolve) => { window.setTimeout(resolve, REREAD_MS) })
      ])
      if (said && !cancelled && input.current?.value === text) write(setText, () => correctSpoken(text, before, said))
    }

    const finish = async (quiet, whole) => {
      setError('')
      setRetry(null)
      setTranscribing(true)
      try {
        const isUntouched = typedAt.current < startedAt
        if (isLive) {
          await live.finish()
          typedAt.current = 0
          show()
          if (isLive && heard) pieces.length = 0
        }
        await send().catch(send)
        if (isLive && heard && isUntouched) await correct(whole)
        setBrowserOnly(false)
      } catch (sendError) {
        setError(sendError.message)
        setRetry(() => () => finish())
        setBrowserOnly(Boolean(Recognition)) // la prochaine fois, sans l'IA
        return null
      } finally {
        setTranscribing(false)
      }
      const text = input.current?.value.trim() || ''
      if (heard || (quiet && text)) return text
      setError(NOTHING)
      return null
    }

    const recording = recordVoice({
      rate: LIVE_RATE,
      onSound: live.send,
      onLevel: (level) => { meter.current?.style.setProperty('--voix', level.toFixed(2)); live.listen(level) },
      onPiece: (piece) => {
        if (cancelled || piece.size < MIN_BYTES) return
        pieces.push(piece)
        if (!isLive) send().catch(() => {})
      },
      onEnd: () => { if (session.current === current) stop() }
    })
    const current = {
      cancel: () => { cancelled = true; live.close(); recording.then((recorder) => recorder.stop(), () => {}) },
      // Micro coupé avant même d'être autorisé : l'enregistrement s'arrête dès qu'il s'ouvre.
      finish: (quiet) => recording.then((recorder) => recorder.stop()).then((whole) => finish(quiet, whole), () => null)
    }
    recording.then(() => setOpening(false), (recordError) => { live.close(); fail(current, ERRORS[recordError.name] || BROKEN) })
    return current
  }

  const listenWithBrowser = (setText) => {
    let spoke = false
    let silences = 0
    let typing = 0
    let recognition = null
    const text = () => input.current?.value.trim() || ''
    const current = {
      cancel: () => { window.clearTimeout(typing); recognition.abort() },
      finish: () => new Promise((resolve) => {
        window.clearTimeout(typing)
        // Le dernier mot arrive souvent juste après l'arrêt.
        recognition.onend = () => resolve(text())
        window.setTimeout(() => resolve(text()), LAST_WORD_MS)
        recognition.stop()
      }),
      // Cette dictée réécrit sa phrase à chaque mot : elle s'arrête le temps d'une correction, puis repart du texte corrigé.
      onTyping: () => {
        if (typing) window.clearTimeout(typing)
        else recognition.abort()
        typing = window.setTimeout(() => {
          typing = 0
          if (session.current === current) listen()
        }, TYPING_MS)
      }
    }
    const listen = () => {
      const before = input.current?.value || ''
      let heard = false
      recognition = new Recognition()
      recognition.lang = langue === 'en' ? 'en-US' : 'fr-FR'
      recognition.continuous = true
      recognition.interimResults = true
      recognition.onresult = (event) => {
        if (typing || (session.current && session.current !== current)) return
        heard = true
        spoke = true
        write(setText, () => followedBy(before, readSpeech(event.results)))
      }
      recognition.onerror = (event) => {
        if (event.error === 'no-speech' || event.error === 'aborted') return
        // Il marchait il y a un instant : c'est la relance qui est refusée (iPhone), pas le micro.
        fail(current, spoke ? SILENT : ERRORS[event.error] || BROKEN)
      }
      recognition.onend = () => {
        if (typing || session.current !== current) return
        silences = heard ? 0 : silences + 1
        if (silences >= MAX_SILENCES) fail(current, SILENT)
        else listen()
      }
      try { recognition.start() } catch { window.setTimeout(() => fail(current, BROKEN)) }
    }
    listen()
    return current
  }

  const start = (setText, context) => {
    session.current?.cancel()
    setError('')
    setRetry(null)
    setSeconds(0)
    setListening(true)
    setOpening(records)
    guideSounds.micOn()
    session.current = records ? listenWithAi(setText, context) : listenWithBrowser(setText)
  }

  // Cinq minutes suffisent à raconter un parcours : au-delà, le micro a sans doute été oublié.
  useEffect(() => { if (seconds >= MAX_SECONDS) stop() })

  const field = { ref: input, onInput: () => { typedAt.current = Date.now(); session.current?.onTyping?.() } }

  return { supported: records || Boolean(Recognition), records, meter, field, listening, opening, writing, transcribing, seconds, error, retry, start, stop }
}
