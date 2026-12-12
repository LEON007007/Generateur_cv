import React from 'react'
import { Link } from 'react-router-dom'
import { FileText, Mail, PenLine, Send } from 'lucide-react'
import { APPLICATION_STATUSES } from '../models/applicationStatuses'
import { TEMPLATE_CATALOG } from '../models/templateCatalog'
import { Avatar, BarList, ErrorBox, Loading, PageHeader, Panel, RefreshButton, Since, displayName, number, shortDate, useAdminData } from './shared'

const FEED_ICON = { cv: FileText, letter: PenLine, application: Send }
const templateTitle = (id) => TEMPLATE_CATALOG.find((template) => template.id === id)?.title || id

// Inscriptions des 30 derniers jours, une barre par jour (la date exacte s'affiche au survol).
function SignupChart({ series }) {
  const max = Math.max(1, ...series.map((day) => day.count))
  const total = series.reduce((sum, day) => sum + day.count, 0)
  return (
    <figure className="adm-chart">
      <div className="adm-chart-bars" role="img" aria-label={`${total} inscriptions sur 30 jours`}>
        {series.map((day) => (
          <span key={day.date} className="adm-chart-col" title={`${shortDate.format(new Date(day.date))} : ${day.count}`}>
            <i style={{ height: `${Math.max(day.count ? 8 : 2, (day.count / max) * 100)}%` }} className={day.count ? '' : 'is-zero'} />
          </span>
        ))}
      </div>
      <figcaption className="adm-chart-axis">
        <span>{shortDate.format(new Date(series[0].date))}</span>
        <span>Aujourd’hui</span>
      </figcaption>
    </figure>
  )
}

export default function Overview() {
  const { data, loading, error, reload } = useAdminData('overview')

  return (
    <>
      <PageHeader title="Vue d’ensemble" lede="Ce qui se passe sur douzCv en ce moment.">
        <RefreshButton onClick={reload} loading={loading} />
      </PageHeader>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!data && loading && <Loading />}
      {data && (
        <div className="adm-grid">
          <section className="adm-kpis" aria-label="Chiffres clés">
            <Link to="/utilisateurs" className="adm-kpi">
              <strong>{number.format(data.users.total)}</strong>
              <span>inscrits</span>
              <small>+{data.users.new7d} cette semaine</small>
            </Link>
            <Link to="/utilisateurs" className="adm-kpi">
              <strong>{number.format(data.users.active24h)}</strong>
              <span>actifs aujourd’hui</span>
              <small>{data.users.active7d} sur 7 jours</small>
            </Link>
            <Link to="/modeles" className="adm-kpi">
              <strong>{number.format(data.counts.cvs)}</strong>
              <span>CV enregistrés</span>
              <small>{data.counts.letters} lettres</small>
            </Link>
            <Link to="/candidatures" className="adm-kpi">
              <strong>{number.format(data.counts.applications)}</strong>
              <span>candidatures suivies</span>
              <small>{data.counts.emails} e-mails envoyés</small>
            </Link>
          </section>

          <Panel title="Inscriptions sur 30 jours" className="adm-span-2" aside={<span className="adm-muted">{data.users.banned} compte{data.users.banned > 1 ? 's' : ''} bloqué{data.users.banned > 1 ? 's' : ''}</span>}>
            <SignupChart series={data.signups} />
          </Panel>

          <Panel title="Dernières actions" className="adm-feed-panel">
            {data.activity.length ? (
              <ol className="adm-feed">
                {data.activity.map((item, index) => {
                  const Icon = FEED_ICON[item.type] || Mail
                  return (
                    <li key={`${item.type}-${item.at}-${index}`}>
                      <span className={`adm-feed-icon adm-feed-icon--${item.type}`}><Icon size={14} aria-hidden="true" /></span>
                      <span className="adm-feed-text">
                        <Link to={`/utilisateurs/${item.userId}`}>{item.user}</Link> · {item.text}
                        <Since at={item.at} />
                      </span>
                    </li>
                  )
                })}
              </ol>
            ) : <p className="adm-muted adm-empty-line">Aucune action pour le moment.</p>}
          </Panel>

          <Panel title="Modèles les plus utilisés" aside={<Link to="/modeles" className="adm-link">Gérer</Link>}>
            <BarList items={Object.entries(data.templates).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, value]) => ({ label: templateTitle(id), value }))} empty="Aucun CV enregistré." />
          </Panel>

          <Panel title="Candidatures par étape" aside={<Link to="/candidatures" className="adm-link">Détails</Link>}>
            <BarList items={APPLICATION_STATUSES.map((status) => ({ label: status.label, value: data.statuses[status.id] || 0, color: status.accent }))} />
          </Panel>

          <Panel title="Derniers inscrits" className="adm-span-2" aside={<Link to="/utilisateurs" className="adm-link">Tous</Link>}>
            <ul className="adm-people">
              {data.recentUsers.map((user) => (
                <li key={user.id}>
                  <Link to={`/utilisateurs/${user.id}`}>
                    <Avatar user={user} size={32} />
                    <span><strong>{displayName(user)}</strong><small>inscrit <Since at={user.createdAt} /></small></span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </>
  )
}
