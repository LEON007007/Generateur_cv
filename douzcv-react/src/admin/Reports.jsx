import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, EyeOff } from 'lucide-react'
import { adminDataAction } from '../controllers/adminController'
import { ErrorBox, Loading, PageHeader, Panel, RefreshButton, Since, displayName, useAdminData } from './shared'

/** Discussions signalées dans l'espace recrutement, avec la copie des messages. */
export default function Reports() {
  const { data, loading, error, reload } = useAdminData('reports')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const users = new Map((data?.users || []).map((user) => [user.id, user]))
  const nameOf = (id) => (users.has(id) ? displayName(users.get(id)) : 'Compte supprimé')

  const act = async (body, message) => {
    setBusy(true)
    try {
      await adminDataAction(body)
      setNotice(message)
      reload()
    } catch (actionError) {
      setNotice(actionError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Signalements" lede="Les discussions signalées dans l’espace recrutement. Les deux personnes sont déjà bloquées entre elles. Pour fermer un compte, ouvrez sa fiche.">
        <RefreshButton onClick={reload} loading={loading} />
      </PageHeader>
      {notice && <p className="adm-notice" role="status">{notice}</p>}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && !data.reports.length && <p className="adm-muted">Aucun signalement à traiter.</p>}
      {data?.reports.map((report) => (
        <Panel key={report.id} title={`Contre ${nameOf(report.reported_id)}, par ${nameOf(report.reporter_id)}`} className="adm-report">
          <p><strong>Raison :</strong> {report.reason}</p>
          <details>
            <summary>Lire les {report.excerpt.length} derniers messages</summary>
            <ul className="adm-sent">
              {report.excerpt.map((message) => (
                <li key={message.id}><strong>{nameOf(message.sender_id)}</strong><p>{message.body}</p><small className="adm-muted"><Since at={message.created_at} /></small></li>
              ))}
            </ul>
          </details>
          <div className="adm-page-actions">
            {users.has(report.reported_id) && <Link to={`/utilisateurs/${report.reported_id}`} className="app-btn app-btn--ghost app-btn--sm">Voir la fiche{users.get(report.reported_id).banned ? ' (compte bloqué)' : ''}</Link>}
            {data.shared[report.reported_id] > 0 && (
              <button type="button" className="app-btn app-btn--ghost app-btn--sm" disabled={busy} onClick={() => act({ action: 'unshareCvs', userId: report.reported_id }, 'Ses CV ne sont plus visibles dans Recrutement.')}>
                <EyeOff size={15} aria-hidden="true" /> Retirer ses CV de Recrutement
              </button>
            )}
            <button type="button" className="app-btn app-btn--primary app-btn--sm" disabled={busy} onClick={() => act({ action: 'closeReport', reportId: report.id }, 'Signalement classé.')}>
              <Check size={15} aria-hidden="true" /> Classer
            </button>
          </div>
          <small className="adm-muted"><Since at={report.created_at} /></small>
        </Panel>
      ))}
    </>
  )
}
