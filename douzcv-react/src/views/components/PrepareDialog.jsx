import React, { useEffect, useRef, useState } from 'react'
import { saveAs } from 'file-saver'
import { ArrowUpRight, Check, Copy, Download, Loader2, RefreshCw } from 'lucide-react'
import { requireCompleteCv } from '../../controllers/cvCompletenessController'
import { prepareMessage } from '../../controllers/matinController'
import { renderSavedCvPdfs } from '../../controllers/savedCvPdfController'
import { useCVStore } from '../../models/cvStore'
import { guideSounds } from '../../models/guideSounds'
import AppDialog from './AppDialog'

// Messages déjà écrits (ou en cours), corrections comprises : rouvrir la fenêtre ne redemande rien à l'IA.
const written = new Map()

function Step({ number, title, done, children }) {
  return (
    <li className={done ? 'is-done' : undefined}>
      <span className="prepare-mark">{done ? <><Check size={17} strokeWidth={3} aria-hidden="true" /><span className="sr-only">Fait</span></> : number}</span>
      <div><h3>{title}</h3>{children}</div>
    </li>
  )
}

/** Annonce sans e-mail du recruteur : le message est écrit et le CV est prêt, la personne postule elle-même sur le site. `cv` : CV de l'envoi automatique. */
export default function PrepareDialog({ offer, cv, onClose }) {
  const key = `${offer.id} ${cv?.updatedAt}`
  const { applications, addApplication, updateApplication } = useCVStore()
  const [message, setMessage] = useState(null) // { body, english }
  const [done, setDone] = useState({})
  const [failure, setFailure] = useState({}) // { write?, copy?, pdf? }
  const [isRendering, setIsRendering] = useState(false)
  const textRef = useRef(null)
  const next = ['copy', 'pdf', 'open'].find((step) => !done[step])
  const tone = (step) => `app-btn ${next === step ? 'app-btn--yellow' : 'app-btn--ghost'}`
  const finish = (step) => setDone((steps) => ({ ...steps, [step]: true }))

  const write = () => {
    setFailure({})
    if (!written.has(key)) written.set(key, prepareMessage(offer.id))
    written.get(key).then(setMessage, (error) => { written.delete(key); setFailure({ write: error.message }) })
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(write, [key])

  const edit = (event) => {
    const edited = { ...message, body: event.target.value }
    written.set(key, Promise.resolve(edited))
    setMessage(edited)
    setDone((steps) => ({ ...steps, copy: false }))
  }
  const copy = () => navigator.clipboard.writeText(message.body).then(() => { setFailure({}); finish('copy') }, () => {
    textRef.current.select()
    setFailure({ copy: 'Votre navigateur refuse la copie. Le texte est sélectionné : copiez-le vous-même.' })
  })
  const download = async () => {
    setIsRendering(true)
    setFailure({})
    try {
      requireCompleteCv(cv.cv)
      const [{ blob, filename }] = await renderSavedCvPdfs(cv, { includeLetter: false })
      saveAs(blob, filename)
      finish('pdf')
    } catch (error) {
      setFailure({ pdf: error.message })
    } finally {
      setIsRendering(false)
    }
  }
  const markApplied = () => {
    const now = new Date().toISOString()
    const applied = { status: 'applied', appliedAt: now }
    const tracked = applications.find(({ url }) => url === offer.url)
    if (tracked) updateApplication(tracked.id, applied)
    else {
      addApplication({
        id: crypto.randomUUID(), ...applied, createdAt: now, title: offer.title, company: offer.company || '', city: offer.city || '', url: offer.url,
        source: offer.source, description: offer.title, publishedAt: offer.publishedAt || '', jobOfferId: offer.id, cvId: cv?.id
      })
    }
    guideSounds.check(true)
    onClose()
  }

  return (
    <AppDialog
      title="Postulez en une minute"
      size="md"
      onClose={onClose}
      footer={<><p className="prepare-done">C’est envoyé ? Nous le notons dans votre Suivi.</p><button type="button" className={`app-btn ${next ? 'app-btn--ghost' : 'app-btn--yellow'}`} onClick={markApplied}><Check size={17} strokeWidth={2.8} aria-hidden="true" /> J’ai postulé</button></>}
    >
      <p className="prepare-offer" translate="no"><strong>{offer.title}</strong>{offer.company && <span>{offer.company}</span>}</p>
      <ol className="prepare-steps" tabIndex={-1} data-autofocus>
        <Step number={1} title="Copiez le message" done={done.copy}>
          {message ? (
            <>
              {message.english && <p>L’annonce est en anglais : le message aussi.</p>}
              <textarea ref={textRef} value={message.body} onChange={edit} rows={6} aria-label="Message pour le recruteur" translate="no" />
              <button type="button" className={tone('copy')} onClick={copy} disabled={!message.body.trim()}>{done.copy ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />} {done.copy ? 'Copié' : 'Copier'}</button>
            </>
          ) : failure.write ? (
            <button type="button" className="app-btn app-btn--ghost" onClick={write}><RefreshCw size={17} aria-hidden="true" /> Réessayer</button>
          ) : <p className="prepare-wait" role="status"><Loader2 size={17} className="spin-animate" aria-hidden="true" /> <span>douzCv écrit votre message. Quelques secondes…</span></p>}
          {(failure.write || failure.copy) && <p className="app-field-error" role="alert">{failure.write || failure.copy}</p>}
        </Step>
        <Step number={2} title="Téléchargez votre CV" done={done.pdf}>
          <button type="button" className={tone('pdf')} onClick={download} disabled={!cv || isRendering}>
            {isRendering ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <Download size={17} aria-hidden="true" />} {isRendering ? 'Préparation…' : 'Mon CV en PDF'}
          </button>
          {failure.pdf && <p className="app-field-error" role="alert">{failure.pdf}</p>}
        </Step>
        <Step number={3} title="Ouvrez l’annonce" done={done.open}>
          <p>Suivez ses consignes, collez votre message et joignez votre CV. Ne payez jamais pour un emploi.</p>
          <a className={tone('open')} href={offer.url} target="_blank" rel="noopener noreferrer" onClick={() => finish('open')}>Ouvrir l’annonce <ArrowUpRight size={17} aria-hidden="true" /></a>
        </Step>
      </ol>
    </AppDialog>
  )
}
