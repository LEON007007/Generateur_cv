import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { BellRing, FileText, Flag, Mail, PenLine, Send } from 'lucide-react'
import { APPLICATION_STATUSES } from '../models/applicationStatuses'
import { TEMPLATE_CATALOG } from '../models/templateCatalog'
import Donut from './Donut'
import InstallLine from './InstallLine'
import { Avatar, BarList, ErrorBox, Loading, PageHeader, Panel, RefreshButton, Since, displayName, number, useAdminData } from './shared'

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

// Dates du serveur au format AAAA-MM-JJ (jours UTC) : lues à midi UTC pour ne jamais glisser d'un jour.
const dayOf = (date) => new Date(`${date}T12:00:00Z`)
const longDay = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const tickDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const plural = (count, word) => `${number.format(count)} ${word}${count > 1 ? 's' : ''}`

// Graduations lisibles : 0 à 4 une par une, au-delà 0, la moitié et le haut (arrondi au pair).
function scaleFor(max) {
  if (max <= 4) return { top: Math.max(1, max), ticks: Array.from({ length: Math.max(1, max) + 1 }, (_, i) => i) }
  const top = Math.ceil(max / 2) * 2
  return { top, ticks: [0, top / 2, top] }
}

// Inscriptions des 30 derniers jours : une barre par jour, chiffres clés au-dessus, détail au survol.
function SignupChart({ series }) {
  const [hovered, setHovered] = useState(null)
  const total = series.reduce((sum, day) => sum + day.count, 0)
  const lastWeek = series.slice(-7).reduce((sum, day) => sum + day.count, 0)
  const peak = series.reduce((best, day) => (day.count > best.count ? day : best), series[0])
  const { top, ticks } = scaleFor(peak.count)
  const last = series.length - 1

  return (
    <figure className="adm-chart">
      <dl className="adm-chart-stats">
        <div><dt>Sur 30 jours</dt><dd>{plural(total, 'inscription')}</dd></div>
        <div><dt>Ces 7 derniers jours</dt><dd>{plural(lastWeek, 'inscription')}</dd></div>
        <div><dt>Moyenne</dt><dd>{(total / series.length).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} par jour</dd></div>
        {peak.count > 0 && <div><dt>Meilleur jour</dt><dd>{peak.count} le {tickDay.format(dayOf(peak.date))}</dd></div>}
      </dl>

      <div className="adm-chart-plot">
        <div className="adm-chart-grid" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} style={{ bottom: `${(tick / top) * 100}%` }}><em>{tick}</em></span>
          ))}
        </div>
        <div className="adm-chart-bars" role="img" aria-label={`${plural(total, 'inscription')} sur 30 jours, dont ${lastWeek} ces 7 derniers jours. Meilleur jour : ${peak.count} le ${tickDay.format(dayOf(peak.date))}.`}>
          {series.map((entry, index) => (
            <span
              key={entry.date}
              className={`adm-chart-col${index === last ? ' is-today' : ''}${hovered === index ? ' is-hovered' : ''}`}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
            >
              {entry.count > 0 && hovered !== index && <b style={{ bottom: `calc(${(entry.count / top) * 100}% + 3px)` }}>{entry.count}</b>}
              {hovered === index && (
                <span className={`adm-chart-tip${index > last - 4 ? ' is-end' : index < 4 ? ' is-start' : ''}`} style={{ bottom: `calc(${(entry.count / top) * 100}% + 8px)` }} aria-hidden="true">
                  <strong>{entry.count ? plural(entry.count, 'inscription') : 'Aucune inscription'}</strong>
                  <span>{index === last ? 'Aujourd’hui' : longDay.format(dayOf(entry.date))}</span>
                </span>
              )}
              <i style={{ height: entry.count ? `${(entry.count / top) * 100}%` : '2px' }} className={entry.count ? '' : 'is-zero'} />
            </span>
          ))}
        </div>
      </div>

      <div className="adm-chart-axis" aria-hidden="true">
        {series.map((entry, index) => ((last - index) % 7 === 0 ? (
          <span key={entry.date} className={index === last ? 'is-last' : ''} style={{ left: `${((index + 0.5) / series.length) * 100}%` }}>
            {index === last ? 'Aujourd’hui' : tickDay.format(dayOf(entry.date))}
          </span>
        ) : null))}
      </div>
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
          {data.reports > 0 && (
            <Link to="/signalements" className="adm-alert"><Flag size={18} aria-hidden="true" /> {plural(data.reports, 'signalement')} à traiter</Link>
          )}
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
          <InstallLine />
          <Link to="/utilisateurs?statut=push" className="adm-push-line">
            <BellRing size={18} aria-hidden="true" />
            <span><strong>{number.format(data.reachable)}</strong> sur {plural(data.users.total, 'inscrit')} {data.reachable > 1 ? 'ont' : 'a'} accepté les notifications</span>
          </Link>

          <Panel title="Nouvelles inscriptions" className="adm-span-2" aside={<span className="adm-muted">une barre = un jour</span>}>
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
