import React from 'react'
import { X } from 'lucide-react'
import { SEND_STATUS } from '../../models/morningReport'

const when = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Candidatures automatiques : prévues, envoyées et leur texte exact. */
export default function AutoSends({ sends, onRemove }) {
  return (
    <div className="morning-card">
      <h3>Vos candidatures automatiques</h3>
      {sends.length ? sends.map((send) => (
        <details key={send.id} className="morning-report">
          <summary>
            <span className={`auto-send-status is-${send.status}`}>{SEND_STATUS[send.status]}</span>{' '}
            <span>{send.offer.title}{send.offer.company ? `, ${send.offer.company}` : ''}</span>{' '}
            <time dateTime={send.sent_at || send.created_at}>{send.mode === 'test' ? 'essai' : ''} {send.sent_at ? when.format(new Date(send.sent_at)) : ''}</time>
          </summary>
          <p className="morning-text">
            {send.mode === 'test' ? 'Le vrai message partirait à' : 'Recruteur'} : {send.to_email}{'\n'}
            Cette offre vous va à {send.score} sur 100{'\n'}
            <a href={send.url} target="_blank" rel="noopener noreferrer">Voir l’annonce</a>
            {send.note && `\n${send.note}`}
            {send.body && <span translate="no">{`\n\nObjet : ${send.subject}\n\n${send.body}`}</span>}
          </p>
          {send.status === 'queued' && (
            <button type="button" className="app-btn app-btn--ghost app-btn--sm auto-send-remove" onClick={() => onRemove(send.id)}><X size={14} aria-hidden="true" /> Ne pas postuler</button>
          )}
        </details>
      )) : <p className="morning-note">Rien encore. Vos candidatures apparaîtront ici dès 7&nbsp;h.</p>}
    </div>
  )
}
