import React from 'react'
import { APPLICATION_STATUSES, statusLabel } from '../models/applicationStatuses'
import { BarList, ErrorBox, Loading, PageHeader, Panel, RefreshButton, Since, number, useAdminData } from './shared'

const CHANNELS = { gmail_api: 'Envoyé depuis douzCv', gmail_compose: 'Ouvert dans Gmail', mailto: 'Messagerie du téléphone' }
const EMAIL_STATUSES = { sent: 'Envoyés', opened: 'Préparés', failed: 'Échecs' }
const statusColor = (id) => APPLICATION_STATUSES.find((status) => status.id === id)?.accent

export default function Applications() {
  const { data, loading, error, reload } = useAdminData('applications')

  return (
    <>
      <PageHeader title="Candidatures" lede="Les candidatures suivies par tous les utilisateurs, et les e-mails envoyés aux recruteurs.">
        <RefreshButton onClick={reload} loading={loading} />
      </PageHeader>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <div className="adm-grid">
          <section className="adm-kpis" aria-label="Chiffres clés">
            <div className="adm-kpi"><strong>{number.format(data.total)}</strong><span>candidatures suivies</span></div>
            <div className="adm-kpi"><strong>{number.format(data.statuses.applied || 0)}</strong><span>envoyées</span></div>
            <div className="adm-kpi"><strong>{number.format(data.statuses.interview || 0)}</strong><span>entretiens</span></div>
            <div className="adm-kpi"><strong>{number.format(data.emails.statuses.sent || 0)}</strong><span>e-mails envoyés</span><small>{data.emails.statuses.failed || 0} échec{(data.emails.statuses.failed || 0) > 1 ? 's' : ''}</small></div>
          </section>

          <Panel title="Par étape">
            <BarList items={APPLICATION_STATUSES.map((status) => ({ label: status.label, value: data.statuses[status.id] || 0, color: status.accent }))} />
          </Panel>
          <Panel title="E-mails">
            <BarList items={Object.entries(data.emails.statuses).map(([id, value]) => ({ label: EMAIL_STATUSES[id] || id, value }))} empty="Aucun e-mail pour le moment." />
            <BarList items={Object.entries(data.emails.channels).map(([id, value]) => ({ label: CHANNELS[id] || id, value, color: '#5A6473' }))} empty="" />
          </Panel>
          <Panel title="Origine des offres">
            <BarList items={Object.entries(data.sources).sort((a, b) => b[1] - a[1]).map(([id, value]) => ({ label: id === '—' ? 'Ajoutée à la main' : id, value }))} />
          </Panel>

          <Panel title="Dernières candidatures" className="adm-span-3 adm-panel--flush">
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead><tr><th scope="col">Poste</th><th scope="col">Entreprise</th><th scope="col">Ville</th><th scope="col">Étape</th><th scope="col">Mise à jour</th></tr></thead>
                <tbody>
                  {data.recent.map((app, index) => (
                    <tr key={`${app.title}-${app.updated_at}-${index}`}>
                      <td data-label="Poste"><strong>{app.title}</strong></td>
                      <td data-label="Entreprise">{app.company || '—'}</td>
                      <td data-label="Ville">{app.city || '—'}</td>
                      <td data-label="Étape"><span className="adm-pill" style={{ color: statusColor(app.status) }}>{statusLabel(app.status)}</span></td>
                      <td data-label="Mise à jour"><Since at={app.updated_at} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!data.recent.length && <p className="adm-state">Aucune candidature pour le moment.</p>}
          </Panel>
        </div>
      )}
    </>
  )
}
