import React, { useEffect, useState } from 'react'
import { Loader2, Mail, Paperclip, PenSquare, RefreshCw, Send } from 'lucide-react'
import { listSentEmails } from '../../controllers/applicationEmailController'

const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const STATUS_LABELS = {
  sent: { label: 'Envoyé', tone: 'ok' },
  failed: { label: 'Échec', tone: 'error' },
  opened: { label: 'Ouvert dans Gmail', tone: 'neutral' }
}

/** Onglet E-mails : envoi direct, historique des envois et bouton « Nouvel e-mail ». */
export default function EmailHistory({ version, onCompose, onDirect }) {
  const [emails, setEmails] = useState(null)
  const [error, setError] = useState('')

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
        <span className="direct-email-banner-icon" aria-hidden="true"><Send size={20} /></span>
        <span className="direct-email-banner-text">
          <strong>Envoi direct à une entreprise</strong>
          <span>Saisissez son adresse, répondez à 3 questions : l’IA rédige le mail, CV et lettre joints.</span>
        </span>
      </button>

      <div className="email-history-head">
        <div>
          <h2 id="email-history-title">E-mails envoyés</h2>
          <p>Vos candidatures partent de votre Gmail, CV et lettre joints.</p>
        </div>
        <button type="button" className="app-btn app-btn--ghost" onClick={onCompose}>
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
        <ul className="email-history-list">
          {emails.map((email) => {
            const status = STATUS_LABELS[email.status] || STATUS_LABELS.opened
            return (
              <li key={email.id} className="email-history-item">
                <div className="email-history-main">
                  <p className="email-history-subject">{email.subject ? <span translate="no">{email.subject}</span> : '(sans objet)'}</p>
                  <p className="email-history-meta">
                    À {email.to_email}
                    {email.applications?.title ? ` · ${email.applications.title}${email.applications.company ? ` – ${email.applications.company}` : ''}` : ''}
                  </p>
                  {(email.cvs?.title || email.attachments?.length > 0) && (
                    <p className="email-history-meta">
                      <Paperclip size={13} aria-hidden="true" />
                      {email.attachments?.length ? email.attachments.map((file) => file.name).join(', ') : email.cvs?.title}
                    </p>
                  )}
                </div>
                <div className="email-history-side">
                  <span className={`email-history-status is-${status.tone}`}>{status.label}</span>
                  <time dateTime={email.sent_at || email.created_at}>{dateFormatter.format(new Date(email.sent_at || email.created_at))}</time>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
