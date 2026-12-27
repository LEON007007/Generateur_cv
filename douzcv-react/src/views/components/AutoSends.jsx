import React from 'react'
import { X } from 'lucide-react'

const STATUS = {
  queued: 'Prévue', sending: 'En cours', sent: 'Envoyée', failed: 'Non envoyée', skipped: 'Écartée', unknown: 'À vérifier'
}
const when = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Candidatures automatiques : prévues, envoyées et leur texte exact. */
export default function AutoSends({ sends, onRemove }) {
  return (
    <div className="morning-card">
      <h3>Candidatures automatiques</h3>
      {sends.length ? sends.map((send) => (
        <details key={send.id} className="morning-report">
          <summary>
            <span className={`auto-send-status is-${send.status}`}>{STATUS[send.status]}</span>{' '}
            <span>{send.offer.title}{send.offer.company ? `, ${send.offer.company}` : ''}</span>{' '}
            <time dateTime={send.sent_at || send.created_at}>{send.mode === 'test' ? 'essai' : ''} {send.sent_at ? when.format(new Date(send.sent_at)) : ''}</time>
          </summary>
          <p className="morning-text">
            {send.mode === 'test' ? 'Destinataire si ce n’était pas un essai' : 'Destinataire'} : {send.to_email}{'\n'}
            Proximité avec votre CV : {send.score}/100{'\n'}
            <a href={send.url} target="_blank" rel="noopener noreferrer">Voir l’annonce</a>
            {send.note && `\n${send.note}`}
            {send.body && `\n\nObjet : ${send.subject}\n\n${send.body}`}
          </p>
          {send.status === 'queued' && (
            <button type="button" className="app-btn app-btn--ghost app-btn--sm auto-send-remove" onClick={() => onRemove(send.id)}><X size={14} aria-hidden="true" /> Ne pas postuler</button>
          )}
        </details>
      )) : <p className="morning-note">Rien pour l’instant. Les candidatures prévues apparaîtront ici après le passage de 7&nbsp;h.</p>}
    </div>
  )
}
