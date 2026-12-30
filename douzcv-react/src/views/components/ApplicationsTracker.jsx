import React from 'react'
import { ClipboardList, ExternalLink, Mail, Trash2 } from 'lucide-react'
import { askRemoval } from '../../models/confirmStore'
import { APPLICATION_STATUSES, relativeDay } from '../../models/applicationStatuses'

/** Suivi de mes candidatures : les offres suivies et leur statut. */
export default function ApplicationsTracker({ applications, onUpdate, onRemove, onEmail }) {
  const hint = (
    <p className="tracker-hint">
      <ClipboardList aria-hidden="true" />
      <span><strong>À quoi sert cette page ?</strong> C’est le carnet de vos candidatures : où vous avez postulé, et ce qu’il reste à faire. Un recruteur vous répond ? Changez le statut, par exemple « Entretien ».</span>
    </p>
  )
  if (!applications.length) {
    return <>{hint}<p className="offers-empty tracker-empty">Rien pour l’instant. Dans l’onglet « Offres », touchez « Suivre » ou l’enveloppe : l’offre s’ajoute ici.</p></>
  }

  return (
    <>
    {hint}
    <div className="offers-table-wrap tracker">
      <table className="offers-table">
        <thead>
          <tr>
            <th scope="col">Poste</th>
            <th scope="col">Entreprise</th>
            <th scope="col">Statut</th>
            <th scope="col">Ajoutée</th>
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {applications.map((application) => (
            <tr key={application.id}>
              <td data-label="Poste" className="offers-title-cell">
                {application.url
                  ? <a href={application.url} target="_blank" rel="noreferrer">{application.title}</a>
                  : <strong>{application.title}</strong>}
              </td>
              <td data-label="Entreprise">{[application.company, application.city].filter(Boolean).join(' · ') || '—'}</td>
              <td data-label="Statut">
                <select
                  className="tracker-status"
                  value={application.status}
                  style={{ '--status-accent': APPLICATION_STATUSES.find((status) => status.id === application.status)?.accent }}
                  onChange={(event) => onUpdate(application.id, { status: event.target.value })}
                  aria-label="Statut de la candidature"
                >
                  {APPLICATION_STATUSES.map((status) => <option key={status.id} value={status.id}>{status.label}</option>)}
                </select>
              </td>
              <td data-label="Ajoutée" className="offers-date">{relativeDay(application.createdAt) || '—'}</td>
              <td data-label="Actions" className="offers-actions">
                {application.contactEmail && (
                  <button type="button" className="offers-mail-btn" onClick={() => onEmail(application)} title={`Écrire à ${application.contactEmail}`}>
                    <Mail size={16} aria-hidden="true" /><span className="sr-only">Écrire au recruteur</span>
                  </button>
                )}
                {application.url && (
                  <a className="offers-link" href={application.url} target="_blank" rel="noreferrer" title="Voir l’annonce">
                    <ExternalLink size={15} aria-hidden="true" /><span className="sr-only">Voir l’annonce</span>
                  </a>
                )}
                <button type="button" className="tracker-remove" onClick={() => askRemoval('Retirer cette candidature du suivi ?', () => onRemove(application.id), { label: 'Retirer' })} title="Retirer du suivi">
                  <Trash2 size={15} aria-hidden="true" /><span className="sr-only">Retirer du suivi</span>
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  )
}
