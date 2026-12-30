import React, { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Loader2, Mail, PenLine, Send, ShieldAlert, X } from 'lucide-react'
import { askRemoval } from '../../models/confirmStore'
import { useAutoSends } from '../../models/autoSendStore'
import { useCVStore } from '../../models/cvStore'
import { needsGmail } from '../../controllers/gmailController'
import { removeQueuedSend, sendReviewedApplication } from '../../controllers/matinController'
import FiveByFive from './FiveByFive'
import GmailConnectDialog from './GmailConnectDialog'
import { Score } from './MorningReportCard'

const limitFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric' })

/** Une candidature prête : la personne lit, corrige si elle veut, puis envoie ou ignore. */
function ReviewCard({ send, onSend, onIgnore }) {
  const { offer, to_email: to } = send
  const isTest = send.mode === 'test'
  const [text, setText] = useState({ subject: send.subject, body: send.body })
  const [isEditing, setIsEditing] = useState(false)
  const [busy, setBusy] = useState('') // '' | 'send' | 'ignore'
  const [error, setError] = useState(null)
  const [isConnectOpen, setIsConnectOpen] = useState(false)

  const set = (field) => (event) => setText({ ...text, [field]: event.target.value })
  const run = async (name, action) => {
    setBusy(name)
    setError(null)
    try {
      await action()
    } catch (failure) {
      setError(failure)
    } finally {
      setBusy('')
    }
  }

  return (
    <li className="review">
      <Score value={send.score} />
      <div className="review-offer">
        <h4><a href={send.url} target="_blank" rel="noopener noreferrer">{offer.title}<ArrowUpRight size={15} aria-hidden="true" /></a></h4>
        <p>{[offer.company, offer.city].filter(Boolean).join(', ')}</p>
        <p>Pour <strong translate="no">{to.split('@')[0]}<wbr />@{to.split('@')[1]}</strong></p>
      </div>
      <div className="review-message">
        {isEditing ? (
          <>
            <label className="app-field">Objet<input value={text.subject} onChange={set('subject')} maxLength={180} /></label>
            <label className="app-field">Message<textarea value={text.body} onChange={set('body')} rows={12} maxLength={5000} /></label>
          </>
        ) : (
          <details>
            <summary>Lire le message</summary>
            <p className="morning-text" translate="no"><strong>{text.subject}</strong>{`\n\n${text.body}`}</p>
          </details>
        )}
        <p className="review-limit">{isTest ? 'Essai : l’e-mail arrivera chez vous, pas chez le recruteur. ' : 'Votre CV est joint. '}À valider avant {limitFormat.format(Date.parse(send.created_at) + 48 * 3600000)}.</p>
        {error && <p className="app-field-error" role="alert">{error.message}</p>}
        {needsGmail(error) && <button type="button" className="app-btn app-btn--yellow relief relief--yellow" onClick={() => setIsConnectOpen(true)}><Mail size={16} aria-hidden="true" /> Connecter Gmail</button>}
        {isConnectOpen && <GmailConnectDialog returnPath="/candidatures?onglet=matin" onClose={() => setIsConnectOpen(false)} />}
        <div className="review-actions">
          <button type="button" className="app-btn app-btn--primary relief relief--ink" onClick={() => run('send', () => onSend(send, text))} disabled={Boolean(busy) || !text.subject.trim() || !text.body.trim()}>
            {busy === 'send' ? <Loader2 size={16} className="spin-animate" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />} {busy === 'send' ? 'Envoi…' : isTest ? 'Envoyer l’essai' : 'Envoyer'}
          </button>
          <button type="button" className="app-btn app-btn--ghost relief" onClick={() => setIsEditing(!isEditing)} disabled={Boolean(busy)}><PenLine size={16} aria-hidden="true" /> {isEditing ? 'Fermer' : 'Modifier'}</button>
          <button type="button" className="app-btn app-btn--ghost relief" onClick={() => askRemoval('Ignorer cette offre ?', () => run('ignore', () => onIgnore(send)), { text: 'Le message préparé est supprimé et rien ne part.', label: 'Ignorer' })} disabled={Boolean(busy)}><X size={16} aria-hidden="true" /> Ignorer</button>
        </div>
      </div>
    </li>
  )
}

/** En tête de l'onglet « Envoi automatique » : les candidatures qui attendent l'accord de la personne. */
export default function ReviewList() {
  const { reviews, load } = useAutoSends()
  const { applications, addApplication, updateApplication } = useCVStore()
  const [message, setMessage] = useState(null) // { error?: boolean, text }
  const messageRef = useRef(null)
  // La carte et son bouton disparaissent : le résultat reprend le focus.
  useEffect(() => { if (message) messageRef.current?.focus() }, [message])

  const send = async (item, text) => {
    let result
    try {
      result = await sendReviewedApplication(item.id, text)
    } catch (error) {
      // Réponse perdue en route, ou déjà partie depuis un autre appareil : la liste dit ce qu'il en est.
      await load().catch(() => {})
      if (useAutoSends.getState().reviews.some(({ id }) => id === item.id)) throw error
      return setMessage({ error: true, text: `${error.message} Son état est indiqué plus bas, dans « Lire les messages ».` })
    }
    const { status, note, applicationId } = result
    // Même identifiant que sur le serveur : sans cela, la synchronisation remettrait l'ancien Suivi.
    if (applicationId) {
      const { offer } = item
      const applied = { status: 'applied', appliedAt: new Date().toISOString(), contactEmail: item.to_email }
      if (applications.some(({ id }) => id === applicationId)) updateApplication(applicationId, applied)
      else addApplication({ id: applicationId, ...applied, title: offer.title, company: offer.company || '', city: offer.city || '', url: item.url, source: offer.source, description: offer.description || offer.title, publishedAt: offer.publishedAt || '', jobOfferId: offer.id })
    }
    setMessage(status === 'sent'
      ? { text: item.mode === 'test' ? 'Essai envoyé : ouvrez votre boîte mail. Le recruteur n’a rien reçu.' : `Envoyée à ${item.to_email}. Elle est dans votre Suivi.` }
      : { error: true, text: note || 'L’envoi n’est pas confirmé : vérifiez vos messages envoyés dans Gmail.' })
    await load().catch(() => {})
  }
  const ignore = async (item) => {
    await removeQueuedSend(item.id)
    setMessage({ text: `« ${item.offer.title} » est ignorée : rien n’est parti.` })
    await load()
  }

  if (!reviews.length && !message) return null
  return (
    <section className="morning-card review-box" aria-labelledby="review-title">
      <h3 id="review-title">{reviews.length ? <><span className="review-count">{reviews.length}</span> {`candidature${reviews.length > 1 ? 's' : ''} à valider`}</> : 'Plus rien à valider'}</h3>
      {reviews.length > 0 && (
        <>
          <p className="review-intro">Le message est écrit. Lisez-le : il part seulement si vous dites oui.</p>
          <p className="review-warning"><ShieldAlert size={18} aria-hidden="true" /> <span>Adresses gratuites : ouvrez l’annonce avant d’envoyer, et ne payez jamais pour un emploi.</span></p>
        </>
      )}
      {message && <p ref={messageRef} tabIndex={-1} className={`review-result${message.error ? ' is-error' : ''}`} role="status">{message.text}</p>}
      {reviews.length > 0 && (
        <FiveByFive items={reviews}>
          {(visible) => <ul>{visible.map((item) => <ReviewCard key={item.id} send={item} onSend={send} onIgnore={ignore} />)}</ul>}
        </FiveByFive>
      )}
    </section>
  )
}
