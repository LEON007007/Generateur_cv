import React, { useMemo } from 'react'
import {
  Briefcase, Building2, CalendarClock, CalendarDays, Check, ExternalLink, FileSignature,
  GraduationCap, ListChecks, Mail, MapPin, Plus, Sparkles, Target, UserCheck, Users
} from 'lucide-react'
import { extractJobDetails } from '../../controllers/jobDetailsController'
import AppDialog from './AppDialog'

const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const formatDate = (value) => {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : dateFormatter.format(date)
}

// Jours restants avant la date limite (null si inconnue).
const daysLeft = (value) => {
  if (!value) return null
  const end = new Date(value)
  if (Number.isNaN(end.getTime())) return null
  return Math.ceil((end.getTime() + 86400000 - Date.now()) / 86400000)
}

function Fact({ icon: Icon, label, value, tone }) {
  if (!value) return null
  return (
    <div className={`job-fact${tone ? ` is-${tone}` : ''}`}>
      <span className="job-fact-icon" aria-hidden="true"><Icon size={16} /></span>
      <span className="job-fact-text">
        <span className="job-fact-label">{label}</span>
        <span className="job-fact-value">{value}</span>
      </span>
    </div>
  )
}

/**
 * Fenêtre « Voir les détails » d'une offre : poste, entreprise, dates, expérience demandée,
 * niveau d'études, missions, profil recherché, et actions (suivre, postuler, annonce).
 */
export default function JobDetailsDialog({ job, isTracked, onTrack, onEmail, onClose }) {
  const details = useMemo(() => extractJobDetails(job), [job])
  const remaining = daysLeft(job.expiresAt)
  const deadline = job.expiresAt
    ? `${formatDate(job.expiresAt)}${remaining !== null && remaining >= 0 ? ` · ${remaining <= 1 ? 'dernier jour' : `${remaining} jours restants`}` : ''}`
    : ''

  return (
    <AppDialog
      title="Détails de l’offre"
      onClose={onClose}
      size="md"
      footer={(
        <div className="job-details-actions">
          <a className="app-btn app-btn--ghost" href={job.url} target="_blank" rel="noreferrer">
            <ExternalLink size={16} aria-hidden="true" /> Voir l’annonce
          </a>
          {isTracked
            ? <span className="app-btn job-details-tracked"><Check size={16} aria-hidden="true" /> Suivie</span>
            : <button type="button" className="app-btn app-btn--ghost" onClick={() => onTrack(job)}><Plus size={16} aria-hidden="true" /> Suivre</button>}
          {job.contactEmails?.length > 0 && (
            <button type="button" className="app-btn app-btn--primary" data-autofocus onClick={() => onEmail(job)}>
              <Mail size={16} aria-hidden="true" /> Postuler par e-mail
            </button>
          )}
        </div>
      )}
    >
      <article className="job-details">
        <header className="job-details-head">
          <div className="job-details-tags">
            {job.contractType && <span className="job-tag is-contract">{job.contractType}</span>}
            {job.source && <span className="job-tag">{job.source}</span>}
            {job.score >= 40 && <span className="job-tag is-match"><Sparkles size={12} aria-hidden="true" /> Pour vous</span>}
          </div>
          <h3 className="job-details-title">{job.title}</h3>
          {job.company && <p className="job-details-company"><Building2 size={15} aria-hidden="true" /> {job.company}</p>}
        </header>

        <div className="job-facts">
          <Fact icon={MapPin} label="Lieu" value={[job.city, job.country && job.country !== job.city ? job.country : ''].filter(Boolean).join(', ')} />
          <Fact icon={CalendarDays} label="Publiée le" value={formatDate(job.publishedAt)} />
          <Fact icon={CalendarClock} label="Date limite" value={deadline} tone={remaining !== null && remaining <= 3 ? 'urgent' : undefined} />
          <Fact icon={Briefcase} label="Expérience demandée" value={details.experience?.label} tone="highlight" />
          <Fact icon={GraduationCap} label="Niveau d’études" value={details.education} />
          <Fact icon={Users} label="Postes à pourvoir" value={details.positions ? `${details.positions} postes` : ''} />
          <Fact icon={FileSignature} label="Contrat" value={job.contractType} />
          <Fact icon={Mail} label="Contact recruteur" value={job.contactEmails?.join(', ')} />
        </div>

        {details.summary && (
          <section className="job-details-section">
            <h4><Target size={16} aria-hidden="true" /> En bref</h4>
            <p>{details.summary}</p>
          </section>
        )}

        {details.missions.length > 0 && (
          <section className="job-details-section">
            <h4><ListChecks size={16} aria-hidden="true" /> Missions</h4>
            <ul>{details.missions.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        )}

        {details.profile.length > 0 && (
          <section className="job-details-section">
            <h4><UserCheck size={16} aria-hidden="true" /> Profil recherché</h4>
            <ul>{details.profile.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        )}

        {!details.summary && (
          <p className="job-details-empty">L’annonce ne donne pas plus de détails ici : consultez-la sur le site d’origine.</p>
        )}
      </article>
    </AppDialog>
  )
}
