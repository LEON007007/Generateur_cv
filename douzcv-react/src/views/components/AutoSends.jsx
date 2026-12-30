import React from 'react'
import { ArrowUpRight, ChevronDown, X } from 'lucide-react'
import { askRemoval } from '../../models/confirmStore'
import { SEND_STATUS } from '../../models/morningReport'

const when = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Candidatures automatiques : prévues, envoyées et leur texte exact. */
export default function AutoSends({ sends, onRemove }) {
  return (
    <>
      {sends.map((send) => (
        <details key={send.id} id={`envoi-${send.id}`} className="morning-report">
          <summary>
            <span className="morning-row">
              <strong>{send.offer.title}</strong>
              {send.offer.company && <span>{send.offer.company}</span>}
              <span className="morning-row-state">
                <span className={`auto-send-status is-${send.status}`}>{SEND_STATUS[send.status]}</span>
                {send.mode === 'test' && <span>essai</span>}
                {send.sent_at && <time dateTime={send.sent_at}>{when.format(new Date(send.sent_at))}</time>}
              </span>
            </span>
            <ChevronDown size={20} aria-hidden="true" />
          </summary>
          <dl className="morning-send">
            <div><dt>{send.mode === 'test' ? 'Le vrai message partirait à' : 'Recruteur'}</dt><dd translate="no">{send.to_email}</dd></div>
            {send.body && <div><dt>Objet</dt><dd translate="no">{send.subject}</dd></div>}
          </dl>
          {send.note && <p className="morning-note">{send.note}</p>}
          {send.body && <p className="morning-text" translate="no">{send.body}</p>}
          <div className="morning-send-actions">
            <a className="app-btn app-btn--ghost app-btn--sm" href={send.url} target="_blank" rel="noopener noreferrer">Voir l’annonce <ArrowUpRight size={15} aria-hidden="true" /></a>
            {send.status === 'queued' && <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => askRemoval('Ne pas postuler à cette offre ?', () => onRemove(send.id), { text: 'Le message préparé est supprimé et rien ne part.', label: 'Ne pas postuler' })}><X size={15} aria-hidden="true" /> Ne pas postuler</button>}
          </div>
        </details>
      ))}
    </>
  )
}
