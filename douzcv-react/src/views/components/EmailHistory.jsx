import React, { useEffect, useState } from 'react'
import { ChevronRight, Loader2, Mail, Paperclip, PenSquare, RefreshCw } from 'lucide-react'
import { getEmailBody, listSentEmails } from '../../controllers/applicationEmailController'
import AiLogo from './AiLogo'
import AppDialog from './AppDialog'

const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const STATUS_LABELS = {
  sent: { label: 'Envoyé', tone: 'ok' },
  failed: { label: 'Échec', tone: 'error' },
  opened: { label: 'Ouvert dans Gmail', tone: 'neutral' }
}

const fullDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const sentAt = (email) => new Date(email.sent_at || email.created_at)
const filesOf = (email) => (email.attachments?.length ? email.attachments.map((file) => file.name) : [email.cvs?.title].filter(Boolean))

/** Un e-mail envoyé, comme dans une boîte mail. */
function EmailReader({ email, onClose }) {
  const [message, setMessage] = useState({ text: null, error: '' })
  useEffect(() => { getEmailBody(email.id).then((text) => setMessage({ text, error: '' }), (error) => setMessage({ text: null, error: error.message })) }, [email.id])
  const status = STATUS_LABELS[email.status] || STATUS_LABELS.opened
  return (
    <AppDialog title={<span translate="no">{email.subject || '(sans objet)'}</span>} onClose={onClose} size="md" footer={<button type="button" className="app-btn app-btn--ghost" onClick={onClose}>Fermer</button>}>
      <article className="email-reader">
        <header>
          <span className="email-reader-avatar" aria-hidden="true">{email.to_email[0].toUpperCase()}</span>
          <div>
            <p>À <strong translate="no">{email.to_email}</strong></p>
            <time dateTime={email.sent_at || email.created_at}>{fullDate.format(sentAt(email))}</time>
          </div>
          <span className={`email-history-status is-${status.tone}`}>{status.label}</span>
        </header>
        {message.error ? <p className="app-field-error" role="alert">{message.error}</p>
          : message.text === null ? <p className="mycv-loading" role="status"><Loader2 size={18} className="spin-animate" aria-hidden="true" /> Chargement…</p>
            : <p className="email-reader-text" translate="no">{message.text || '(message vide)'}</p>}
        {filesOf(email).length > 0 && (
          <ul aria-label="Pièces jointes">{filesOf(email).map((name) => <li key={name} translate="no"><Paperclip size={14} aria-hidden="true" /> {name}</li>)}</ul>
        )}
      </article>
    </AppDialog>
  )
}

/** Onglet E-mails : envoi direct, historique des envois et bouton « Nouvel e-mail ». */
export default function EmailHistory({ version, onCompose, onDirect }) {
  const [emails, setEmails] = useState(null)
  const [error, setError] = useState('')
  const [opened, setOpened] = useState(null)

  const load = async () => {
    setError('')
    try {
      setEmails(await listSentEmails())
    } catch (loadError) {
      setError(loadError.message)
      setEmails([])
    }
  }

  useEffect(() => { load() }, [version])

  return (
    <section className="email-history" aria-labelledby="email-history-title">
      <button type="button" className="direct-email-banner" onClick={onDirect}>
        <AiLogo size={40} />
        <span className="direct-email-banner-text">
          <strong>Envoi direct à une entreprise</strong>
          <span>Répondez à 3 questions : l’IA rédige le mail, CV et lettre joints.</span>
        </span>
        <ChevronRight size={20} aria-hidden="true" />
      </button>

      <div className="tracker-hint email-history-head">
        <Mail aria-hidden="true" />
        <div>
          <h2 id="email-history-title">E-mails envoyés</h2>
          <p>Touchez un e-mail pour relire son message.</p>
        </div>
        <button type="button" className="app-btn relief" onClick={onCompose}>
          <PenSquare size={16} aria-hidden="true" /> E-mail libre
        </button>
      </div>

      {error && (
        <p className="mycv-error" role="alert">
          {error}
          <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={load}><RefreshCw size={14} /> Réessayer</button>
        </p>
      )}

      {emails === null ? (
        <p className="mycv-loading" role="status"><Loader2 size={18} className="spin-animate" /> Chargement…</p>
      ) : emails.length === 0 ? (
        <div className="mycv-empty">
          <Mail size={36} aria-hidden="true" />
          <h3>Aucun e-mail envoyé pour l’instant</h3>
          <p>Cliquez sur ✉ à côté d’une offre, ou sur « Envoi direct ».</p>
        </div>
      ) : (
        <>
        <p className="email-history-cols" aria-hidden="true"><span>Message</span><span>Envoyé à</span><span>Statut</span><span>Date</span></p>
        <ul className="email-history-list">
          {emails.map((email) => {
            const status = STATUS_LABELS[email.status] || STATUS_LABELS.opened
            return (
              <li key={email.id}>
                <button type="button" className="email-history-item" onClick={() => setOpened(email)}>
                  <strong>{email.subject ? <span translate="no">{email.subject}</span> : '(sans objet)'}</strong>
                  <span className="email-history-to"><span>À </span><span translate="no">{email.to_email}</span></span>
                  {filesOf(email).length > 0 && <span className="email-history-file" translate="no"><Paperclip size={14} aria-hidden="true" /> {filesOf(email).join(', ')}</span>}
                  <span className={`email-history-status is-${status.tone}`}>{status.label}</span>
                  <time dateTime={email.sent_at || email.created_at}>{dateFormatter.format(sentAt(email))}</time>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
        </>
      )}
      {opened && <EmailReader email={opened} onClose={() => setOpened(null)} />}
    </section>
  )
}
