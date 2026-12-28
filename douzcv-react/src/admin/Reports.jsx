import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, EyeOff, UserRound } from 'lucide-react'
import { adminDataAction } from '../controllers/adminController'
import { groupReports } from '../models/adminFilters'
import { StatusPill, useUserActions } from './Users'
import { Avatar, ErrorBox, Loading, PageHeader, Panel, RefreshButton, Since, displayName, useAdminData } from './shared'

const plural = (count) => `${count} signalement${count > 1 ? 's' : ''}`

/** Comptes signalés dans les messages de Recrutement : un cadre par compte, avec chaque signalement reçu. */
export default function Reports() {
  const { data, loading, error, reload } = useAdminData('reports')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const account = useUserActions({ onUpdated: reload, onDeleted: reload })
  const users = new Map((data?.users || []).map((user) => [user.id, user]))
  const nameOf = (id) => (users.has(id) ? displayName(users.get(id)) : 'Compte supprimé')
  const accounts = groupReports(data?.reports || [], users)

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
      <PageHeader title="Signalements" lede="Les comptes signalés dans les messages de Recrutement, du plus signalé au moins signalé. Lisez les messages, puis bloquez le compte ou classez le signalement.">
        <RefreshButton onClick={reload} loading={loading} />
      </PageHeader>
      {[notice, account.notice].filter(Boolean).map((message) => <p key={message} className="adm-notice" role="status">{message}</p>)}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && !accounts.length && <p className="adm-muted">Aucun compte signalé.</p>}
      {accounts.map(({ id, user, reports }) => (
        <Panel key={id} className="adm-report">
          <header className="adm-report-head">
            <Avatar user={user || { id: '?' }} size={48} />
            <div>
              <h2>{nameOf(id)}</h2>
              {user && <p className="adm-muted">{user.email}</p>}
            </div>
            <span className="adm-report-count">{plural(reports.length)}</span>
            {user && <StatusPill user={user} />}
          </header>
          {user && (
            <div className="adm-page-actions">
              {account.buttons(user)}
              {data.shared[id] > 0 && (
                <button type="button" className="app-btn app-btn--ghost app-btn--sm" disabled={busy} onClick={() => act({ action: 'unshareCvs', userId: id }, `Les CV de ${nameOf(id)} ne sont plus visibles dans Recrutement.`)}>
                  <EyeOff size={15} aria-hidden="true" /> Retirer ses CV de Recrutement
                </button>
              )}
              <Link to={`/utilisateurs/${id}`} className="app-btn app-btn--ghost app-btn--sm"><UserRound size={15} aria-hidden="true" /> Voir la fiche</Link>
            </div>
          )}
          <ul className="adm-report-list">
            {reports.map((report) => (
              <li key={report.id}>
                <p className="adm-report-reason">« {report.reason} »</p>
                <small className="adm-muted">Signalé par {nameOf(report.reporter_id)}, <Since at={report.created_at} /></small>
                <details>
                  <summary>Lire les {report.excerpt.length} derniers messages</summary>
                  <ul className="adm-sent">
                    {report.excerpt.map((message) => (
                      <li key={message.id} className={message.sender_id === id ? 'is-reported' : ''}><strong>{nameOf(message.sender_id)}</strong><p>{message.body}</p><small className="adm-muted"><Since at={message.created_at} /></small></li>
                    ))}
                  </ul>
                </details>
                <button type="button" className="app-btn app-btn--primary app-btn--sm" disabled={busy} onClick={() => act({ action: 'closeReport', reportId: report.id }, 'Signalement classé.')}>
                  <Check size={15} aria-hidden="true" /> Classer
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      ))}
      {account.dialog}
    </>
  )
}
