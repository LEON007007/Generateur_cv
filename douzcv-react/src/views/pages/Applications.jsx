import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BriefcaseBusiness, ClipboardList, Plus, X } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { jobToApplication } from '../../controllers/applicationController'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import JobSpreadsheet from '../components/JobSpreadsheet'
import CandidatureLock from '../components/CandidatureLock'
import ApplicationAnalysisDialog from '../components/ApplicationAnalysisDialog'
import { useApplicationAnalysis } from '../hooks/useApplicationAnalysis'

const EMPTY_FORM = () => ({ title: '', company: '', city: '', url: '', applyEmail: '', publishedAt: new Date().toISOString().slice(0, 10), description: '' })

const sameOffer = (application, job) => (job.url && application.url === job.url)
  || (application.title && application.title.trim().toLowerCase() === job.title.trim().toLowerCase())

export default function Applications() {
  const navigate = useNavigate()
  const { applications, addApplication, personalInfo, experiences, education, skills, applicationCv, selectApplicationCv, clearApplicationCv, selectedTemplate } = useCVStore()
  const completeness = getCvCompleteness({ personalInfo, experiences, education, skills })
  const { analysisError, setAnalysisError, reviewingId, setReviewingId, analyze, applySuggestion } = useApplicationAnalysis()
  const [analyzingJobId, setAnalyzingJobId] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)

  const handleCreate = (event) => {
    event.preventDefault()
    setFormError('')
    if (!form.title.trim() || !form.description.trim()) {
      setFormError('Renseignez au minimum le titre et le texte de l’offre.')
      return
    }
    if (form.url && !/^https?:\/\//i.test(form.url)) {
      setFormError('Le lien doit commencer par http:// ou https://.')
      return
    }
    const applyEmail = form.applyEmail.trim()
    addApplication({
      ...form,
      title: form.title.trim(),
      company: form.company.trim(),
      city: form.city.trim() || 'Cameroun',
      applyEmail,
      applyEmails: applyEmail ? [applyEmail] : [],
      applyChannel: applyEmail ? 'email' : form.url ? 'site' : ''
    })
    setForm(EMPTY_FORM())
    setIsFormOpen(false)
    navigate('/suivi')
  }

  // « Évaluer IA » depuis le tableau : l'offre rejoint le suivi, puis l'analyse est lancée.
  const handleAnalyzeOffer = async (job) => {
    let target = applications.find((item) => sameOffer(item, job))
    if (!target) {
      target = { id: `application_${Date.now()}`, status: 'interested', ...jobToApplication(job) }
      addApplication(target)
    }
    setAnalyzingJobId(job.id)
    await analyze(target)
    setAnalyzingJobId('')
  }

  // Verrou : un CV complet doit être sélectionné (et le rester) pour accéder à l'espace.
  if (!applicationCv || !completeness.complete) {
    return (
      <CandidatureLock
        cv={{ name: `${personalInfo.firstName} ${personalInfo.lastName}`.trim(), title: personalInfo.title, template: selectedTemplate }}
        completeness={completeness}
        onSelect={selectApplicationCv}
      />
    )
  }

  const reviewing = applications.find((item) => item.id === reviewingId)

  return (
    <main className="applications-page" aria-labelledby="applications-title">
      <header className="applications-header">
        <div>
          <p className="applications-eyebrow"><BriefcaseBusiness size={15} />Candidatures · Cameroun & International</p>
          <h1 id="applications-title">Mes candidatures</h1>
          <p className="applications-intro">Repérez les offres récentes, ajoutez-les à votre suivi, puis postulez par e-mail depuis douzCv.</p>
          <p className="applications-cv-chip">
            <span className="applications-cv-chip-dot" aria-hidden="true" />
            CV utilisé : <strong>{applicationCv.name || 'Mon CV'}</strong>
            <button type="button" onClick={clearApplicationCv}>Changer de CV</button>
          </p>
        </div>

        <div className="applications-header-actions">
          <Link to="/suivi" className="applications-suivi-link">
            <ClipboardList size={16} aria-hidden="true" />
            <span>Suivi<span className="hide-on-mobile"> de mes candidatures</span></span>
            <span className="applications-suivi-count">{applications.length}</span>
          </Link>
          <button type="button" className="applications-primary-button" onClick={() => setIsFormOpen((open) => !open)}>
            <Plus size={17} />
            <span>Ajouter une offre</span>
          </button>
        </div>
      </header>

      {/* Formulaire manuel d'ajout d'offre */}
      {isFormOpen && (
        <form className="application-form" onSubmit={handleCreate}>
          <div className="application-form-heading">
            <div>
              <p className="applications-eyebrow">Nouvelle opportunité</p>
              <h2>Ajouter une offre manuellement</h2>
            </div>
            <button type="button" className="application-close-button" aria-label="Fermer le formulaire" onClick={() => setIsFormOpen(false)}>
              <X size={19} />
            </button>
          </div>
          <div className="application-form-grid">
            <label>Intitulé du poste<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Ex. Responsable commercial" /></label>
            <label>Entreprise<input value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} placeholder="Nom de l’entreprise" /></label>
            <label>Ville<input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} placeholder="Douala, Yaoundé…" /></label>
            <label>Date de publication<input type="date" value={form.publishedAt} onChange={(event) => setForm({ ...form, publishedAt: event.target.value })} /></label>
            <label>E-mail du recruteur<input type="email" value={form.applyEmail} onChange={(event) => setForm({ ...form, applyEmail: event.target.value })} placeholder="recrutement@entreprise.cm" /></label>
            <label>Lien de l’offre<input type="url" value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="https://…" /></label>
            <label className="application-form-wide">Texte de l’offre<textarea required rows="6" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Collez ici les missions et les critères de l’annonce" /></label>
          </div>
          {formError && <p role="alert" className="application-error">{formError}</p>}
          <div className="application-form-footer">
            <p>Les offres sont enregistrées dans votre navigateur.</p>
            <button className="applications-primary-button" type="submit">
              <Plus size={16} /> Enregistrer l’offre
            </button>
          </div>
        </form>
      )}

      {analysisError && (
        <p role="alert" className="applications-banner-error">
          {analysisError}
          <button type="button" aria-label="Masquer le message" onClick={() => setAnalysisError('')}><X size={15} /></button>
        </p>
      )}

      <JobSpreadsheet
        onAddApplication={addApplication}
        onAnalyzeOffer={handleAnalyzeOffer}
        existingApplications={applications}
        analyzingId={analyzingJobId}
      />

      {reviewing?.analysis && (
        <ApplicationAnalysisDialog application={reviewing} onClose={() => setReviewingId('')} onApply={applySuggestion} />
      )}
    </main>
  )
}
