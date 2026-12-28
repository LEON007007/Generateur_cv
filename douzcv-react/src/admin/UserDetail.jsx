import React from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, MessageSquare } from 'lucide-react'
import { APPLICATION_STATUSES, statusLabel } from '../models/applicationStatuses'
import { TEMPLATE_CATALOG } from '../models/templateCatalog'
import { Avatar, ErrorBox, Loading, Panel, Since, displayName, fullDate, useAdminData } from './shared'
import { PushPill, StatusPill, useUserActions } from './Users'

const templateTitle = (id) => TEMPLATE_CATALOG.find((template) => template.id === id)?.title || id
const statusColor = (id) => APPLICATION_STATUSES.find((status) => status.id === id)?.accent || '#5A6473'

export default function UserDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, loading, error, reload, setData } = useAdminData('user', id)
  const actions = useUserActions({
    onUpdated: (updated) => setData((current) => ({ ...current, user: updated })),
    onDeleted: () => navigate('/utilisateurs', { replace: true })
  })

  return (
    <>
      <Link to="/utilisateurs" className="adm-back"><ArrowLeft size={15} aria-hidden="true" /> Utilisateurs</Link>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <>
          <header className="adm-profile">
            <Avatar user={data.user} size={64} />
            <div className="adm-profile-text">
              <h1 className="adm-title">{displayName(data.user)}</h1>
              <p className="adm-lede">{data.user.email} <StatusPill user={data.user} /></p>
            </div>
            <div className="adm-page-actions">
              <Link className="app-btn app-btn--ghost app-btn--sm" to={`/messages?a=${encodeURIComponent(data.user.id)}`}><MessageSquare size={15} aria-hidden="true" /> Message</Link>
              {actions.buttons(data.user)}
            </div>
          </header>
          {actions.notice && <p className="adm-notice" role="status">{actions.notice}</p>}

          <div className="adm-grid">
            <dl className="adm-facts adm-span-3">
              <div><dt>Inscription</dt><dd>{fullDate.format(data.user.createdAt)}</dd></div>
              <div><dt>Dernière connexion</dt><dd>{data.user.lastSignInAt ? fullDate.format(data.user.lastSignInAt) : 'Jamais connecté'}</dd></div>
              <div><dt>Dernière activité</dt><dd>{data.user.lastActiveAt ? <Since at={data.user.lastActiveAt} /> : 'Aucune'}</dd></div>
              <div><dt>Notifications</dt><dd><PushPill devices={data.devices} />{data.devices.length > 0 && <> <Since at={data.devices.at(-1).created_at} /></>}</dd></div>
              <div><dt>CV</dt><dd>{data.counts.cvs}</dd></div>
              <div><dt>Lettres</dt><dd>{data.counts.letters}</dd></div>
              <div><dt>Candidatures</dt><dd>{data.counts.applications} · {data.counts.emails} e-mail{data.counts.emails > 1 ? 's' : ''}</dd></div>
            </dl>

            <Panel title={`CV (${data.cvs.length})`} className="adm-span-2-of-3">
              {data.cvs.length ? (
                <ul className="adm-rows">
                  {data.cvs.map((cv) => (
                    <li key={cv.id}>
                      <i className="adm-swatch" style={{ background: cv.accent_color }} aria-hidden="true" />
                      <span><strong>{cv.title}</strong><small>{templateTitle(cv.template)}{cv.is_application_cv ? ' · CV de candidature' : ''}</small></span>
                      <Since at={cv.updated_at} />
                    </li>
                  ))}
                </ul>
              ) : <p className="adm-muted adm-empty-line">Aucun CV enregistré.</p>}
            </Panel>

            <Panel title="Identifiant">
              <p className="adm-code">{data.user.id}</p>
            </Panel>

            <Panel title={`Candidatures (${data.applications.length})`} className="adm-span-3">
              {data.applications.length ? (
                <ul className="adm-rows">
                  {data.applications.map((app) => (
                    <li key={app.id}>
                      <i className="adm-swatch" style={{ background: statusColor(app.status) }} aria-hidden="true" />
                      <span><strong>{app.title}</strong><small>{[app.company, app.city].filter(Boolean).join(', ')}</small></span>
                      <span className="adm-pill" style={{ color: statusColor(app.status) }}>{statusLabel(app.status)}</span>
                      <Since at={app.updated_at} />
                    </li>
                  ))}
                </ul>
              ) : <p className="adm-muted adm-empty-line">Aucune candidature suivie.</p>}
            </Panel>
          </div>
        </>
      )}
      {actions.dialog}
    </>
  )
}
