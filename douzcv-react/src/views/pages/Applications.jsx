import React, { useState } from 'react'
import { BriefcaseBusiness, ClipboardList, Search } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import { openGmailForApplication } from '../../controllers/applicationEmailController'
import CandidatureLock from '../components/CandidatureLock'
import JobOffersBoard from '../components/JobOffersBoard'
import ApplicationsTracker from '../components/ApplicationsTracker'
import '../styles/applications-space.css'

export default function Applications() {
  const {
    applications, addApplication, updateApplication, removeApplication,
    personalInfo, experiences, education, skills, coverLetter, guestUser,
    applicationCv, selectApplicationCv, clearApplicationCv, selectedTemplate
  } = useCVStore()
  const flush = useSyncStatus((state) => state.flush)
  const completeness = getCvCompleteness({ personalInfo, experiences, education, skills })
  const [view, setView] = useState('offers') // 'offers' | 'tracking'

  // Suivre une offre : elle rejoint « Suivi de mes candidatures ».
  const trackOffer = (job) => {
    const existing = applications.find((item) => item.url === job.url)
    if (existing) return existing
    const application = {
      id: crypto.randomUUID(),
      status: 'interested',
      createdAt: new Date().toISOString(),
      title: job.title,
      company: job.company,
      city: job.city,
      url: job.url,
      source: job.source,
      description: job.description || job.title,
      publishedAt: job.publishedAt || '',
      jobOfferId: job.id,
      contactEmail: job.contactEmails?.[0] || ''
    }
    addApplication(application)
    return application
  }

  // ✉ : Gmail s'ouvre avec un message prêt ; l'offre est suivie et passe à « Candidature envoyée ».
  const emailRecruiter = (jobOrApplication) => {
    const application = jobOrApplication.contactEmails ? trackOffer(jobOrApplication) : jobOrApplication
    openGmailForApplication({
      application,
      personalInfo,
      coverLetter,
      accountEmail: guestUser?.email,
      beforeRecord: flush
    })
    if (application.status === 'interested') {
      updateApplication(application.id, { status: 'applied', appliedAt: new Date().toISOString() })
    }
  }

  if (!applicationCv || !completeness.complete) {
    return (
      <CandidatureLock
        cv={{ name: `${personalInfo.firstName} ${personalInfo.lastName}`.trim(), title: personalInfo.title, template: selectedTemplate }}
        completeness={completeness}
        onSelect={selectApplicationCv}
      />
    )
  }

  return (
    <main className="applications-page" aria-labelledby="applications-title">
      <header className="applications-header">
        <div>
          <p className="applications-eyebrow"><BriefcaseBusiness size={15} />Offres d’emploi au Cameroun</p>
          <h1 id="applications-title">Mes candidatures</h1>
          <p className="applications-cv-chip">
            <span className="applications-cv-chip-dot" aria-hidden="true" />
            CV utilisé : <strong>{applicationCv.name || 'Mon CV'}</strong>
            <button type="button" onClick={clearApplicationCv}>Changer de CV</button>
          </p>
        </div>
        <div className="applications-view-switcher" role="tablist" aria-label="Espaces de candidature">
          <button type="button" role="tab" aria-selected={view === 'offers'} className={`applications-view-tab${view === 'offers' ? ' is-active' : ''}`} onClick={() => setView('offers')}>
            <Search size={16} aria-hidden="true" /><span>Offres</span>
          </button>
          <button type="button" role="tab" aria-selected={view === 'tracking'} className={`applications-view-tab${view === 'tracking' ? ' is-active' : ''}`} onClick={() => setView('tracking')}>
            <ClipboardList size={16} aria-hidden="true" /><span>Suivi de mes candidatures ({applications.length})</span>
          </button>
        </div>
      </header>

      {view === 'offers'
        ? <JobOffersBoard applications={applications} onTrack={trackOffer} onEmail={emailRecruiter} />
        : <ApplicationsTracker applications={applications} onUpdate={updateApplication} onRemove={removeApplication} onEmail={emailRecruiter} />}
    </main>
  )
}
