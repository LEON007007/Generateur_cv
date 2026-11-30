import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarClock, Check, ClipboardList, ExternalLink, Mail, MapPin, MessageCircle, Phone, Search, Send, Sparkles, Trash2 } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import { buildWhatsappLink, fetchMailStatus } from '../../controllers/mailController'
import { usableApplyUrl, whatsappNumberOf } from '../../controllers/applicationController'
import CandidatureLock from '../components/CandidatureLock'
import ApplicationAnalysisDialog from '../components/ApplicationAnalysisDialog'
import ApplicationEmailComposer from '../components/ApplicationEmailComposer'
import { useApplicationAnalysis } from '../hooks/useApplicationAnalysis'

// Étapes du suivi (identifiants des anciennes colonnes, pour garder les données existantes).
const TRACKING_STATUSES = [
  { id: 'interested', label: 'À envoyer' },
  { id: 'applied', label: 'Envoyée' },
  { id: 'interview', label: 'Entretien' },
  { id: 'offer', label: 'Offre reçue' },
  { id: 'rejected', label: 'Sans suite' }
]

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i
const DAY = 24 * 3600 * 1000

function deadlineInfo(deadline) {
  if (!deadline) return null
  const date = new Date(deadline)
  if (Number.isNaN(date.getTime())) return null
  const days = Math.ceil((date.getTime() + DAY - Date.now()) / DAY) // la date limite inclut toute la journée
  const label = date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
  if (days <= 0) return { tone: 'past', text: `Clôturée le ${label}` }
  if (days <= 3) return { tone: 'soon', text: days === 1 ? `Dernier jour (${label})` : `Plus que ${days} j (${label})` }
  return { tone: 'ok', text: `Jusqu’au ${label}` }
}

function RecruiterEmailField({ onSave }) {
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)
  return (
    <form className="suivi-add-email" onSubmit={(event) => {
      event.preventDefault()
      if (!EMAIL_PATTERN.test(value.trim())) { setInvalid(true); return }
      onSave(value.trim())
    }}>
      <label>
        <span className="sr-only">E-mail du recruteur</span>
        <input type="email" value={value} aria-invalid={invalid} onChange={(event) => { setValue(event.target.value); setInvalid(false) }} placeholder="Ajouter l’e-mail du recruteur" />
      </label>
      <button type="submit">Ajouter</button>
    </form>
  )
}

function TrackingCard({ application, onUpdate, onRemove, onCompose, onAnalyze, onReview, analyzing }) {
  const deadline = deadlineInfo(application.deadline)
  const email = application.applyEmail || application.applyEmails?.[0] || ''
  const applyUrl = usableApplyUrl(application.applyUrl)
  const siteUrl = applyUrl || application.url
  const whatsappNumber = whatsappNumberOf(application)
  const lastEmail = application.emails?.[application.emails.length - 1]
  const score = application.analysis?.score
  const whatsappMessage = `Bonjour, je souhaite postuler au poste de ${application.title}${application.company ? ` chez ${application.company}` : ''}. Puis-je vous envoyer mon CV ?`
  const whatsappLink = whatsappNumber ? buildWhatsappLink(whatsappNumber, whatsappMessage) : ''

  return (
    <article className={`suivi-card is-${application.status || 'interested'}`}>
      <div className="suivi-card-main">
        <div className="suivi-card-heading">
          <span className="application-company-mark" aria-hidden="true">{(application.company || application.title || 'O').slice(0, 1).toUpperCase()}</span>
          <div>
            <h3>{application.title}</h3>
            <p>{application.company || 'Entreprise à préciser'}</p>
          </div>
        </div>

        <div className="suivi-card-meta">
          {application.city && <span><MapPin size={12} aria-hidden="true" />{application.city}</span>}
          {application.source && <span>{application.source}</span>}
          {application.publishedAt && <span>Publiée le {new Date(application.publishedAt).toLocaleDateString('fr-FR')}</span>}
          {deadline && <span className={`suivi-deadline is-${deadline.tone}`}><CalendarClock size={12} aria-hidden="true" />{deadline.text}</span>}
        </div>

        <div className="suivi-card-contact">
          {email ? (
            <span className="suivi-contact"><Mail size={13} aria-hidden="true" />{email}</span>
          ) : (
            <RecruiterEmailField onSave={(value) => onUpdate(application.id, { applyEmail: value, applyEmails: [value], applyChannel: 'email' })} />
          )}
          {application.applyPhone && (
            <a className="suivi-contact" href={`tel:${application.applyPhone}`}>
              {whatsappNumber ? <MessageCircle size={13} aria-hidden="true" /> : <Phone size={13} aria-hidden="true" />}
              {application.applyPhone}{whatsappNumber ? ' · WhatsApp' : ''}
            </a>
          )}
        </div>

        {lastEmail && (
          <p className="suivi-sent-line">
            <Check size={13} aria-hidden="true" />
            Envoyée par e-mail le {new Date(lastEmail.sentAt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })} à {lastEmail.to}
            {application.emails.length > 1 && ` (${application.emails.length} envois)`}
          </p>
        )}

        {score != null && (
          <button type="button" className={`suivi-score is-${score >= 70 ? 'high' : score >= 45 ? 'medium' : 'low'}`} onClick={() => onReview(application.id)}>
            <strong>{score}/100</strong><span>{application.analysis.summary}</span>
          </button>
        )}
      </div>

      <div className="suivi-card-side">
        <label className="suivi-status">
          <span className="sr-only">Étape de la candidature</span>
          <select value={application.status || 'interested'} onChange={(event) => onUpdate(application.id, { status: event.target.value })}>
            {TRACKING_STATUSES.map((status) => <option key={status.id} value={status.id}>{status.label}</option>)}
          </select>
        </label>

        <div className="suivi-card-actions">
          {email && (
            <button type="button" className="suivi-send-button" onClick={() => onCompose(application.id)}>
              <Send size={14} />{lastEmail ? 'Renvoyer' : 'Envoyer par e-mail'}
            </button>
          )}
          {whatsappLink && (
            <a
              className="suivi-whatsapp-button"
              href={whatsappLink}
              target="_blank"
              rel="noreferrer"
              onClick={() => onUpdate(application.id, { whatsappAt: new Date().toISOString(), ...(application.status === 'interested' || !application.status ? { status: 'applied' } : {}) })}
            >
              <MessageCircle size={14} />WhatsApp
            </a>
          )}
          {siteUrl && (
            <a className="suivi-link-button" href={siteUrl} target="_blank" rel="noreferrer"><ExternalLink size={13} />{applyUrl ? 'Postuler sur le site' : 'Voir l’offre'}</a>
          )}
          <button type="button" className="suivi-link-button" disabled={analyzing} onClick={() => onAnalyze(application)}>
            <Sparkles size={13} />{analyzing ? 'Évaluation…' : score == null ? 'Évaluer IA' : 'Réévaluer'}
          </button>
          <button type="button" className="suivi-remove-button" aria-label={`Retirer ${application.title} du suivi`} title="Retirer du suivi" onClick={() => onRemove(application)}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </article>
  )
}

export default function Tracking() {
  const { applications, updateApplication, removeApplication, personalInfo, experiences, education, skills, applicationCv, selectApplicationCv, selectedTemplate } = useCVStore()
  const completeness = getCvCompleteness({ personalInfo, experiences, education, skills })
  const { analyzingId, analysisError, setAnalysisError, reviewingId, setReviewingId, analyze, applySuggestion } = useApplicationAnalysis()
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [composingId, setComposingId] = useState('')
  const [mailStatus, setMailStatus] = useState({ configured: false, sender: '' })

  useEffect(() => {
    let active = true
    fetchMailStatus().then((status) => { if (active) setMailStatus(status) })
    return () => { active = false }
  }, [])

  const counts = useMemo(() => TRACKING_STATUSES.reduce((acc, status) => {
    acc[status.id] = applications.filter((item) => (item.status || 'interested') === status.id).length
    return acc
  }, {}), [applications])

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('fr')
    return applications.filter((item) => {
      const matchesStatus = statusFilter === 'all' || (item.status || 'interested') === statusFilter
      const matchesSearch = !query || `${item.title} ${item.company} ${item.city}`.toLocaleLowerCase('fr').includes(query)
      return matchesStatus && matchesSearch
    })
  }, [applications, statusFilter, search])

  const withEmail = applications.filter((item) => item.applyEmail || item.applyEmails?.length).length

  if (!applicationCv || !completeness.complete) {
    return (
      <CandidatureLock
        cv={{ name: `${personalInfo.firstName} ${personalInfo.lastName}`.trim(), title: personalInfo.title, template: selectedTemplate }}
        completeness={completeness}
        onSelect={selectApplicationCv}
      />
    )
  }

  const composing = applications.find((item) => item.id === composingId)
  const reviewing = applications.find((item) => item.id === reviewingId)

  const handleSent = (entry) => {
    const application = applications.find((item) => item.id === composingId)
    if (!application) return
    updateApplication(application.id, {
      emails: [...(application.emails || []), entry],
      sentAt: entry.sentAt,
      status: !application.status || application.status === 'interested' ? 'applied' : application.status
    })
  }

  const handleRemove = (application) => {
    if (window.confirm(`Retirer « ${application.title} » de votre suivi ?`)) removeApplication(application.id)
  }

  return (
    <main className="applications-page suivi-page" aria-labelledby="suivi-title">
      <header className="applications-header">
        <div>
          <Link to="/candidatures" className="suivi-back-link"><ArrowLeft size={14} aria-hidden="true" />Offres d’emploi</Link>
          <h1 id="suivi-title">Suivi de mes candidatures</h1>
          <p className="applications-intro">
            {applications.length
              ? `${applications.length} candidature${applications.length > 1 ? 's' : ''} suivie${applications.length > 1 ? 's' : ''} · ${withEmail} avec l’e-mail du recruteur.`
              : 'Ajoutez des offres depuis le tableau pour les suivre ici.'}
          </p>
        </div>
        {!mailStatus.configured && applications.length > 0 && (
          <p className="suivi-mail-off" role="note">Envoi automatique désactivé sur ce serveur : configurez les variables SMTP.</p>
        )}
      </header>

      {applications.length > 0 && (
        <section className="suivi-toolbar" aria-label="Filtres du suivi">
          <div className="suivi-filters" role="group" aria-label="Filtrer par étape">
            <button type="button" className={`suivi-filter${statusFilter === 'all' ? ' is-active' : ''}`} aria-pressed={statusFilter === 'all'} onClick={() => setStatusFilter('all')}>
              Toutes <span>{applications.length}</span>
            </button>
            {TRACKING_STATUSES.map((status) => (
              <button key={status.id} type="button" className={`suivi-filter${statusFilter === status.id ? ' is-active' : ''}`} aria-pressed={statusFilter === status.id} onClick={() => setStatusFilter(status.id)}>
                {status.label} <span>{counts[status.id]}</span>
              </button>
            ))}
          </div>
          <label className="application-search suivi-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Rechercher dans le suivi</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Poste, entreprise, ville" />
          </label>
        </section>
      )}

      {analysisError && (
        <p role="alert" className="applications-banner-error">
          {analysisError}
          <button type="button" aria-label="Masquer le message" onClick={() => setAnalysisError('')}>×</button>
        </p>
      )}

      {applications.length === 0 ? (
        <section className="suivi-empty">
          <span><ClipboardList size={22} /></span>
          <h2>Aucune candidature suivie</h2>
          <p>Dans le tableau des offres, cliquez sur « Suivre » : l’offre arrive ici avec l’e-mail du recruteur quand l’annonce en donne un.</p>
          <Link to="/candidatures" className="applications-primary-button">Voir les offres</Link>
        </section>
      ) : visible.length === 0 ? (
        <p className="suivi-no-result">Aucune candidature ne correspond à ce filtre.</p>
      ) : (
        <section className="suivi-list" aria-label="Candidatures suivies">
          {visible.map((application) => (
            <TrackingCard
              key={application.id}
              application={application}
              onUpdate={updateApplication}
              onRemove={handleRemove}
              onCompose={setComposingId}
              onAnalyze={analyze}
              onReview={setReviewingId}
              analyzing={analyzingId === application.id}
            />
          ))}
        </section>
      )}

      {composing && (
        <ApplicationEmailComposer
          key={composing.id}
          application={composing}
          mailStatus={mailStatus}
          onClose={() => setComposingId('')}
          onSent={handleSent}
        />
      )}

      {reviewing?.analysis && (
        <ApplicationAnalysisDialog application={reviewing} onClose={() => setReviewingId('')} onApply={applySuggestion} />
      )}
    </main>
  )
}
