import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useUser } from '@clerk/react'
import { ArrowRight, CheckCircle2, ChevronRight, Loader2, Mic, Square } from 'lucide-react'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import { keepDraftInMyCvs } from '../../controllers/savedCvController'
import { writeCvFromStory } from '../../controllers/tellCvController'
import { hasCvData, useCVStore } from '../../models/cvStore'
import { safeHtml } from '../../models/safeHtml'
import { useSyncStatus } from '../../models/syncStatusStore'
import { mergeTold, nextQuestion } from '../../models/tellCv'
import AppDialog from './AppDialog'
import useDictation from './useDictation'
import '../styles/tell-cv.css'

const MIN_WORDS = 6
const FIELDS = { phone: { type: 'tel', autoComplete: 'tel' }, email: { type: 'email', autoComplete: 'email' } }
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const period = ({ startDate, endDate }) => [startDate, endDate].filter(Boolean).join(' – ')

/** Le CV écrit, à relire avant de le garder. */
function ToldCv({ cv }) {
  const { personalInfo: info, experiences, education, skills, languages } = cv
  const lines = [...experiences.map((item) => [item, item.title, item.company]), ...education.map((item) => [item, item.degree, item.school])]
  return (
    <div className="tell-cv" translate="no">
      <h3>{`${info.firstName} ${info.lastName}`.trim() || '…'}</h3>
      <p>{[info.title, info.location, info.phone, info.email].filter(Boolean).join(', ')}</p>
      {info.summary && <div dangerouslySetInnerHTML={{ __html: safeHtml(info.summary) }} />}
      {lines.map(([item, name, place]) => (
        <section key={item.id}>
          <strong>{[name, place].filter(Boolean).join(', ')}</strong>
          {period(item) && <small>{period(item)}</small>}
          {item.description && <div dangerouslySetInnerHTML={{ __html: safeHtml(item.description) }} />}
        </section>
      ))}
      {skills.length > 0 && <ul className="tell-tags">{skills.map((skill) => <li key={skill}>{skill}</li>)}</ul>}
      {languages.length > 0 && <p>{languages.map(({ name, level }) => (level ? `${name} (${level})` : name)).join(', ')}</p>}
    </div>
  )
}

/** « Raconte-toi » (éditeur) : on parle, l'IA écrit le CV, demande ce qui manque, puis on relit avant de le garder. */
export default function TellCv() {
  const { user } = useUser()
  const flush = useSyncStatus((state) => state.flush)
  const personalInfo = useCVStore((state) => state.personalInfo)
  const { supported, records, meter, field, listening, opening, writing, transcribing, seconds, error: micError, retry, start, stop } = useDictation()
  // Tout reste ici tant que l'éditeur est ouvert : fermer la fenêtre par erreur ne perd pas le récit.
  const [isOpen, setIsOpen] = useState(false)
  const [step, setStep] = useState('story') // 'story' | 'review' | 'replace'
  const [story, setStory] = useState('')
  const [answers, setAnswers] = useState([])
  const [answer, setAnswer] = useState('')
  const [skipped, setSkipped] = useState([])
  const [typed, setTyped] = useState({}) // téléphone et e-mail, tapés
  const [told, setTold] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [kept, setKept] = useState(null) // pourcentage du CV gardé

  const cv = useMemo(() => told && mergeTold(personalInfo, told, typed), [personalInfo, told, typed])
  const percent = cv ? getCvCompleteness(cv).percent : 0
  const question = cv && nextQuestion(cv, skipped)

  useEffect(() => {
    if (kept === null) return undefined
    const timer = window.setTimeout(() => setKept(null), 7000)
    return () => window.clearTimeout(timer)
  }, [kept])

  // La zone grandit avec les mots. Les iPhone qui ne connaissent pas field-sizing sont mesurés ici ; le CSS borne la hauteur.
  useLayoutEffect(() => {
    const area = document.getElementById('tell-story')
    if (!isOpen || step !== 'story' || !area || CSS.supports('field-sizing', 'content')) return
    area.style.height = 'auto'
    area.style.height = `${area.scrollHeight + 2}px`
    if (listening) area.scrollTop = area.scrollHeight
  }, [isOpen, step, story, listening])

  const close = () => { stop(); setIsOpen(false) }

  const run = async (action) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (runError) {
      setError(runError.message)
    } finally {
      setBusy(false)
    }
  }

  const locked = busy || transcribing

  const writeCv = async () => {
    setError('')
    const text = listening ? await stop({ quiet: true }) : story
    if (text === null) return // la voix n'a pas pu être écrite : le message est affiché
    if (text.trim().split(/\s+/).length < MIN_WORDS) {
      setError('Dites-en un peu plus : votre métier, où vous avez travaillé, vos études.')
      return
    }
    run(async () => {
      setTold(await writeCvFromStory(text, answers))
      setSkipped([])
      setStep('review')
    })
  }

  const sendAnswer = async (event) => {
    event.preventDefault()
    setError('')
    const said = listening ? await stop({ quiet: true }) : answer
    if (said === null) return
    const text = said.trim()
    if (!text) { setError('Répondez, ou touchez « Passer ».'); return }
    if (question.field) {
      const next = { ...typed, [question.field]: text }
      if (nextQuestion(mergeTold(personalInfo, told, next), skipped)?.id === question.id) {
        setError(question.field === 'email' ? 'Cette adresse e-mail n’est pas complète.' : 'Ce numéro n’est pas complet.')
        return
      }
      setTyped(next)
      setAnswer('')
      setError('')
      return
    }
    run(async () => {
      const next = [...answers, { question: [question.text, ...(question.parts || [])].join(' '), answer: text }]
      const nextTold = await writeCvFromStory(story, next)
      setTold(nextTold)
      setAnswers(next)
      setAnswer('')
      // La réponse n'a rien apporté : on passe à la suite au lieu de reposer la même question.
      if (JSON.stringify(nextQuestion(mergeTold(personalInfo, nextTold, typed), skipped)) === JSON.stringify(question)) setSkipped((ids) => [...ids, question.id])
    })
  }

  const skip = () => { stop({ discard: true }); setError(''); setAnswer(''); setSkipped((ids) => [...ids, question.id]) }

  const apply = (saveFirst) => run(async () => {
    if (saveFirst) {
      await flush()
      await keepDraftInMyCvs(user.id)
    }
    // Un nouveau CV : « Enregistrer » ne doit pas écraser celui de Mes CV qui était ouvert.
    useCVStore.setState({ editingSavedCvId: null })
    useCVStore.getState().mergeImportedCV(cv)
    setKept(percent)
    setIsOpen(false)
    setStep('story')
    setStory('')
    setAnswers([])
    setAnswer('')
    setTyped({})
    setTold(null)
  })

  const keep = () => {
    stop({ discard: true })
    setError('')
    if (hasCvData(useCVStore.getState())) setStep('replace')
    else apply(false)
  }

  const mic = (setText, className = '', asked = '') => supported && (
    <button
      type="button"
      ref={meter}
      className={`tell-mic${listening ? ' is-on' : ''}${records ? ' follows-voice' : ''}${className}`}
      onClick={() => { setError(''); if (listening) stop(); else start(setText, { name: `${personalInfo.firstName} ${personalInfo.lastName}`.trim() || user?.fullName || '', question: asked }) }}
      disabled={locked}
      aria-label={listening ? 'Arrêter le micro' : 'Parler'}
    >
      {transcribing ? <Loader2 size={className ? 18 : 30} className="spin-animate" aria-hidden="true" /> : listening ? <Square size={className ? 16 : 26} fill="currentColor" aria-hidden="true" /> : <Mic size={className ? 20 : 36} aria-hidden="true" />}
    </button>
  )
  const problem = (error || micError) && (
    <p className="tell-error" role="alert">
      {error || micError}
      {retry && !error && <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={retry}>Renvoyer ma voix</button>}
    </p>
  )
  const spinner = <Loader2 size={16} className="spin-animate" aria-hidden="true" />

  return (
    <>
      <button type="button" className="letters-link tell-open relief" onClick={() => setIsOpen(true)}>
        <span className="letters-link-icon" aria-hidden="true"><Mic size={20} /></span>
        <span className="letters-link-text"><strong>Raconte-toi</strong><span>Parlez, l’application écrit votre CV</span></span>
        <ChevronRight size={20} aria-hidden="true" />
        <span className="tell-sparks" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></span>
      </button>

      {isOpen && step === 'story' && (
        <AppDialog
          key="story"
          title="Raconte-toi"
          description="Parlez comme à un ami : votre ville, votre métier, où vous avez travaillé, vos études, ce que vous savez faire."
          size="md"
          busy={busy}
          onClose={close}
          footer={(
            <button type="button" className="app-btn app-btn--yellow" onClick={writeCv} disabled={locked}>
              {busy ? <>{spinner} J’écris votre CV…</> : <>Écrire mon CV <ArrowRight size={16} aria-hidden="true" /></>}
            </button>
          )}
        >
          <div className="tell-talk">
            {mic(setStory)}
            <p role="status">{transcribing ? 'Je relis et je corrige…' : opening && listening ? 'J’ouvre le micro…' : listening ? 'Je vous écoute, parlez' : supported ? 'Touchez le micro et parlez' : 'Écrivez, ou touchez le micro de votre clavier.'}</p>
            {listening && <time>{clock(seconds)}</time>}
          </div>
          <div className="tell-label">
            <label className="label" htmlFor="tell-story">Ce que vous avez dit</label>
            {writing && <span className="tell-writing" aria-hidden="true">J’écris<i /><i /><i /></span>}
          </div>
          <textarea
            id="tell-story"
            {...field}
            className={`input-field${listening ? ' is-live' : ''}`}
            rows={6}
            value={story}
            onChange={(event) => setStory(event.target.value)}
            readOnly={busy}
            placeholder={listening ? 'Parlez : vos mots s’écrivent ici en même temps.' : 'Ex. : Je m’appelle Leon Atangana, j’habite à Douala. Je suis caissier depuis deux ans au supermarché…'}
          />
          {listening && story && <p className="tell-hint">Une erreur ? Touchez le texte et corrigez : je continue de vous écouter.</p>}
          {problem}
        </AppDialog>
      )}

      {isOpen && step === 'review' && cv && (
        <AppDialog
          key="review"
          title="Votre CV"
          size="md"
          busy={busy}
          onClose={close}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => { stop({ discard: true }); setError(''); setStep('story') }} disabled={locked}>Changer mon récit</button>
              <button type="button" className={`app-btn app-btn--${question ? 'ghost' : 'yellow'}`} onClick={keep} disabled={locked}>Garder ce CV</button>
            </>
          )}
        >
          <div className="tell-progress" data-autofocus tabIndex={-1} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Avancement du CV">
            <strong>{percent} %</strong>
            <span><i style={{ transform: `scaleX(${percent / 100})` }} /></span>
          </div>
          {question ? (
            <form className="tell-question" onSubmit={sendAnswer}>
              <label htmlFor="tell-answer">
                {question.text}{question.parts?.map((part, index) => (
                  // Un texte par point : chacun se traduit seul (public/langue.js).
                  <React.Fragment key={part}>{index > 0 && ','} <b>{part}</b></React.Fragment>
                ))}
              </label>
              <div>
                <input
                  id="tell-answer"
                  key={question.id}
                  {...field}
                  className="input-field"
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  readOnly={busy}
                  placeholder={transcribing ? 'Je relis et je corrige…' : opening && listening ? 'J’ouvre le micro…' : listening ? 'Je vous écoute…' : 'Votre réponse'}
                  {...FIELDS[question.field]}
                />
                {!question.field && mic(setAnswer, ' tell-mic--small', question.text)}
              </div>
              {problem}
              <p>
                <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={skip} disabled={locked}>Passer</button>
                <button type="submit" className="app-btn app-btn--yellow app-btn--sm" disabled={locked}>{busy ? <>{spinner} J’ajoute…</> : 'Répondre'}</button>
              </p>
            </form>
          ) : problem}
          <ToldCv cv={cv} />
          <p className="tell-privacy">Relisez bien : vous pourrez tout corriger dans le formulaire.</p>
        </AppDialog>
      )}

      {isOpen && step === 'replace' && (
        <AppDialog
          key="replace"
          title="Remplacer le CV en cours ?"
          description="L’éditeur contient déjà un CV. « Enregistrer d’abord » le range dans Mes CV, puis met le nouveau à sa place."
          busy={busy}
          onClose={() => { setError(''); setStep('review') }}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => { setError(''); setStep('review') }} disabled={busy}>Retour</button>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => apply(false)} disabled={busy}>Remplacer</button>
              <button type="button" className="app-btn app-btn--primary" data-autofocus onClick={() => apply(true)} disabled={busy}>{busy && spinner} Enregistrer d’abord</button>
            </>
          )}
        >
          {problem}
        </AppDialog>
      )}

      {kept !== null && (
        <div className="app-toast" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{`Votre CV est dans l’éditeur, rempli à ${kept} %.`}</span>
        </div>
      )}
    </>
  )
}
