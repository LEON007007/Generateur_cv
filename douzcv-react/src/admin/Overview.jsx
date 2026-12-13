import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Mail, PenLine, Send } from 'lucide-react'
import { APPLICATION_STATUSES } from '../models/applicationStatuses'
import { TEMPLATE_CATALOG } from '../models/templateCatalog'
import Donut from './Donut'
import { Avatar, BarList, ErrorBox, Loading, PageHeader, Panel, RefreshButton, Since, displayName, number, shortDate, useAdminData } from './shared'

const FEED_ICON = { cv: FileText, letter: PenLine, application: Send }
// Ordre fixe, du plus récent au plus ancien : une seule teinte, du foncé au clair, gris pour « jamais ».
const ACTIVITY = [
  { id: 'today', label: 'Actifs aujourd’hui', color: '#0F4A96' },
  { id: 'week', label: 'Actifs cette semaine', color: '#2370CD' },
  { id: 'month', label: 'Actifs ce mois-ci', color: '#519CED' },
  { id: 'idle', label: 'Absents depuis 30 j', color: '#9DC8F7' },
  { id: 'never', label: 'Jamais connectés', color: '#B9BDC4' }
]
const PERIODS = [
  { id: '7d', label: '7 derniers jours' },
  { id: '30d', label: '30 derniers jours' },
  { id: 'all', label: 'Depuis le début' }
]
const clock = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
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
  const [period, setPeriod] = useState('30d')
  const { data, loading, error, reload, updatedAt } = useAdminData('overview', null, { period, live: true })
  const periodLabel = PERIODS.find((item) => item.id === period).label.toLowerCase()

  return (
    <>
      <PageHeader title="Vue d’ensemble" lede="Ce qui se passe sur douzCv en ce moment. Les chiffres se mettent à jour tout seuls toutes les 30 secondes.">
        {updatedAt && <span className="adm-live" role="status">À jour à {clock.format(updatedAt)}</span>}
        <label className="adm-select adm-period">
          <span>Période</span>
          <select value={period} onChange={(event) => setPeriod(event.target.value)}>
            {PERIODS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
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

          <Panel title="Activité des inscrits" className="adm-span-2" aside={<Link to="/utilisateurs" className="adm-link">Voir</Link>}>
            <Donut items={ACTIVITY.map((slice) => ({ ...slice, value: data.users.activity[slice.id] || 0 }))} total="inscrits" empty="Aucun inscrit." />
          </Panel>

          <Panel title="Candidatures par étape" className="adm-span-2" aside={<span className="adm-muted">{periodLabel}</span>}>
            <Donut items={APPLICATION_STATUSES.map((status) => ({ id: status.id, label: status.label, value: data.statuses[status.id] || 0, color: status.accent }))} total="candidatures" empty="Aucune candidature sur cette période." />
          </Panel>

          <Panel title="Modèles les plus utilisés" aside={<Link to="/modeles" className="adm-link">Gérer</Link>}>
            <BarList items={Object.entries(data.templates).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, value]) => ({ label: templateTitle(id), value }))} empty="Aucun CV créé sur cette période." />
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
