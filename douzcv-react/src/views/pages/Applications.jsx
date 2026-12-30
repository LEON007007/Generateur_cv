import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useUser } from '@clerk/react'
import { BriefcaseBusiness, ClipboardList, Loader2, Mail, Search, Send } from 'lucide-react'
import { useAutoSends } from '../../models/autoSendStore'
import { blockedBy } from '../../models/morningReport'
import { useCVStore } from '../../models/cvStore'
import { getSavedCv, listSavedCvs, setApplicationCvInCloud } from '../../controllers/savedCvController'
import { getAutomation } from '../../controllers/autoCvController'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import { getGmailStatus } from '../../controllers/gmailController'
import AutopilotCard from '../components/AutopilotCard'
import CandidatureLock from '../components/CandidatureLock'
import JobOffersBoard from '../components/JobOffersBoard'
import ApplicationsTracker from '../components/ApplicationsTracker'
import EmailComposer from '../components/EmailComposer'
import EmailHistory from '../components/EmailHistory'
import DirectEmailDialog from '../components/DirectEmailDialog'
import GmailConnectDialog from '../components/GmailConnectDialog'
import MorningReport from '../components/MorningReport'
import '../styles/applications-space.css'

export default function Applications() {
  const {
    applications, addApplication, updateApplication, removeApplication,
    applicationCv, setApplicationCv
  } = useCVStore()
  const { user } = useUser()
  const userId = user?.id
  const isGmailReady = getGmailStatus(user).connected
  // Lien des rapports et de la cloche : /candidatures?onglet=matin
  const location = useLocation()
  const [view, setView] = useState('offers') // 'offers' | 'tracking' | 'emails' | 'morning'
  useLayoutEffect(() => { if (new URLSearchParams(location.search).get('onglet') === 'matin') setView('morning') }, [location])
  const reviews = useAutoSends((state) => state.reviews.length)
  // null : réglages de l'envoi automatique pas encore chargés.
  const [morningSettings, setMorningSettings] = useState(null)
  const [morningError, setMorningError] = useState('')
  const [isEditingMorning, setIsEditingMorning] = useState(false) // onglet ouvert par « Modifier »
  const openMorning = (edit) => { setIsEditingMorning(edit); setView('morning') }
  const [savedCvs, setSavedCvs] = useState(null)
  const [lockError, setLockError] = useState('')
  const [isChangingCv, setIsChangingCv] = useState(false) // « Changer » : le CV en cours reste choisi tant qu'un autre ne l'est pas
  // Fenêtre d'envoi : { application } (✉ d'une offre ou d'une candidature), { application: null } (nouvel e-mail)
  // ou { application: null, draft } (envoi direct, après les questions)
  const [composer, setComposer] = useState(null)
  const [isDirectOpen, setIsDirectOpen] = useState(false)
  // Écrire à un recruteur demande un Gmail connecté : on le dit avant que la personne ne remplisse quoi que ce soit.
  const [isConnectOpen, setIsConnectOpen] = useState(false)
  const withGmail = (action) => (...args) => (isGmailReady ? action(...args) : setIsConnectOpen(true))
  const [historyVersion, setHistoryVersion] = useState(0)

  const loadSavedCvs = useCallback(async () => {
    setLockError('')
    try {
      setSavedCvs(await listSavedCvs())
    } catch (error) {
      setLockError(error.message)
      setSavedCvs([])
    }
  }, [])

  const loadMorningSettings = useCallback(() => {
    setMorningError('')
    if (userId) getAutomation(userId).then(setMorningSettings, (error) => setMorningError(error.message))
  }, [userId])
  useEffect(loadMorningSettings, [loadMorningSettings])
  // CV de l'envoi automatique (undefined : en cours de lecture ; null : supprimé) et ce qui met l'envoi en pause.
  const [automationCv, setAutomationCv] = useState(undefined)
  const automationCvId = morningSettings?.cv_id
  useEffect(() => {
    let cancelled = false
    setAutomationCv(undefined)
    ;(automationCvId ? getSavedCv(automationCvId) : Promise.resolve(null)).then((cv) => { if (!cancelled) setAutomationCv(cv) }, () => {})
    return () => { cancelled = true }
  }, [automationCvId])
  const blocked = morningSettings?.enabled
    ? blockedBy(morningSettings, { isGmailReady, isCvReady: automationCv === undefined ? undefined : Boolean(automationCv) && getCvCompleteness(automationCv.cv).complete })
    : ''

  useEffect(() => {
    if (!applicationCv || isChangingCv) loadSavedCvs()
  }, [applicationCv, isChangingCv, loadSavedCvs])

  // CV complet des candidatures : il sert au classement IA des offres et au test de compatibilité.
  // undefined : en cours de chargement ; null : introuvable.
  const [applicationSavedCv, setApplicationSavedCv] = useState(undefined)
  const applicationCvId = applicationCv?.cvId
  useEffect(() => {
    let cancelled = false
    setApplicationSavedCv(undefined)
    if (!applicationCvId) return undefined
    getSavedCv(applicationCvId)
      .then((cv) => { if (!cancelled) setApplicationSavedCv(cv) })
      .catch(() => { if (!cancelled) setApplicationSavedCv(null) })
    return () => { cancelled = true }
  }, [applicationCvId])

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
      contactEmail: job.contactEmails?.[0] || '',
      cvId: applicationCv?.cvId
    }
    addApplication(application)
    return application
  }

  // ✉ : la fenêtre d'envoi s'ouvre, déjà remplie pour cette offre (elle est suivie au passage).
  const emailRecruiter = withGmail((jobOrApplication) => {
    const application = jobOrApplication.contactEmails ? trackOffer(jobOrApplication) : jobOrApplication
    setComposer({ application })
  })
  const writeDirect = withGmail(() => setIsDirectOpen(true))

  const handleSent = (application, sentTo = []) => {
    if (application && application.status === 'interested') {
      updateApplication(application.id, { status: 'applied', appliedAt: new Date().toISOString() })
    }
    // Envoi direct : la candidature rejoint le suivi, déjà « envoyée ».
    const draft = composer?.draft
    if (draft && !composer.tracked && sentTo.length) {
      const now = new Date().toISOString()
      addApplication({
        id: crypto.randomUUID(),
        status: 'applied',
        createdAt: now,
        appliedAt: now,
        title: draft.title,
        company: draft.company,
        city: '',
        url: '',
        source: 'Envoi direct',
        description: draft.detail || `Candidature directe : ${draft.title} chez ${draft.company}.`,
        contactEmail: sentTo[0],
        cvId: applicationCv?.cvId
      })
      setComposer((current) => current && { ...current, tracked: true })
    }
    setHistoryVersion((version) => version + 1)
  }

  const selectCv = async (savedCv) => {
    try {
      setApplicationCv(await setApplicationCvInCloud(savedCv.id))
      setIsChangingCv(false)
      return true
    } catch (error) {
      setLockError(error.message)
      return false
    }
  }

  if (!applicationCv || isChangingCv) {
    return <CandidatureLock savedCvs={savedCvs} error={lockError} onSelect={selectCv} onBack={applicationCv && (() => setIsChangingCv(false))} />
  }

  const tabs = [
    { id: 'offers', label: 'Offres', icon: Search },
    { id: 'morning', label: <>Envoi auto<span className="hide-on-mobile">matique</span></>, count: reviews, icon: Send, isOn: morningSettings?.enabled && !reviews && !blocked },
    { id: 'tracking', label: <>Suivi<span className="hide-on-mobile"> de mes candidatures</span></>, count: applications.length, icon: ClipboardList },
    { id: 'emails', label: 'E-mails', icon: Mail }
  ]

  return (
    <main className="applications-page" aria-labelledby="applications-title">
      <header className="applications-header">
        <div>
          <p className="applications-eyebrow"><BriefcaseBusiness size={15} />Plus de 50 sites d’emploi en Afrique, lus pour vous</p>
          <h1 id="applications-title">Mes candidatures</h1>
        </div>
        <p className="applications-cv-chip">
          <span className="applications-cv-chip-dot" aria-hidden="true" />
          <span className="applications-cv-chip-label">CV utilisé</span>
          <strong translate="no">{applicationCv.cvTitle || applicationCv.name || 'Mon CV'}</strong>
          <button type="button" className="relief relief--yellow" onClick={() => setIsChangingCv(true)}>Changer<span className="hide-on-mobile"> de CV</span></button>
        </p>
      </header>

      <div className="applications-view-switcher" role="tablist" aria-label="Espaces de candidature">
        {tabs.map(({ id, label, count, isOn, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            className={`applications-view-tab relief${view === id ? ' is-active relief--ink' : ''}`}
            onClick={() => { setIsEditingMorning(false); setView(id) }}
          >
            <Icon size={16} aria-hidden="true" /><span>{label}</span>
            {count > 0 && <span className="applications-tab-count">{count}</span>}
            {isOn && <span className="applications-tab-on"><span className="sr-only">activé</span></span>}
          </button>
        ))}
      </div>

      {view === 'offers' && <AutopilotCard settings={morningSettings} cv={automationCv} blocked={blocked} onChange={setMorningSettings} onOpen={() => openMorning(false)} onEdit={() => openMorning(true)} onDirect={writeDirect} />}
      {view === 'offers' && (
        <JobOffersBoard
          applications={applications}
          savedCv={applicationSavedCv}
          onTrack={trackOffer}
          onEmail={emailRecruiter}
        />
      )}
      {view === 'morning' && (morningSettings ? (
        <MorningReport settings={morningSettings} automationCv={automationCv} blockedByAccount={blocked} defaultCvId={applicationCv.cvId} startOnForm={isEditingMorning} onChange={setMorningSettings} />
      ) : morningError ? (
        <p className="mycv-error" role="alert">{morningError} <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={loadMorningSettings}>Réessayer</button></p>
      ) : (
        <p className="mycv-loading" role="status"><Loader2 size={18} className="spin-animate" aria-hidden="true" /> Chargement de vos réglages…</p>
      ))}
      {view === 'tracking' && <ApplicationsTracker applications={applications} onUpdate={updateApplication} onRemove={removeApplication} onEmail={emailRecruiter} />}
      {view === 'emails' && (
        <EmailHistory
          version={historyVersion}
          onCompose={withGmail(() => setComposer({ application: null }))}
          onDirect={writeDirect}
        />
      )}

      {isConnectOpen && <GmailConnectDialog reason="Pour écrire à un recruteur, connectez d’abord votre Gmail." returnPath="/candidatures" onClose={() => setIsConnectOpen(false)} />}
      {isDirectOpen && (
        <DirectEmailDialog
          savedCv={applicationSavedCv}
          onClose={() => setIsDirectOpen(false)}
          onReady={(draft) => { setIsDirectOpen(false); setComposer({ application: null, draft }) }}
        />
      )}

      {composer && (
        <EmailComposer
          application={composer.application}
          applicationCv={applicationCv}
          draft={composer.draft}
          onClose={() => setComposer(null)}
          onSent={handleSent}
        />
      )}
    </main>
  )
}
