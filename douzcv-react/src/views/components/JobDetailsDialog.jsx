import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@clerk/react'
import {
  AlertTriangle, Briefcase, Building2, CalendarClock, CalendarDays, Check, CheckCircle2, ExternalLink, FileSignature,
  Gauge, GraduationCap, ListChecks, Loader2, Mail, MapPin, Plus, Sparkles, Target, UserCheck, Users, Wand2
} from 'lucide-react'
import { extractJobDetails } from '../../controllers/jobDetailsController'
import { adaptCvToOffer, buildAdaptedCv, testCompatibility } from '../../controllers/aiJobMatchController'
import { duplicateSavedCv, getSavedCv, prepareSavedCvForEditing } from '../../controllers/savedCvController'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import AppDialog from './AppDialog'

// Le brouillon de l'éditeur contient-il des données saisies ?
const draftHasContent = (state) => {
  const info = state.personalInfo || {}
  return Boolean(`${info.firstName || ''}${info.lastName || ''}${info.title || ''}`.trim()
    || state.experiences?.length || state.education?.length || state.skills?.length)
}

const scoreTone = (score) => (score >= 70 ? 'high' : score >= 45 ? 'medium' : 'low')

// En dessous de ce score, le CV est trop éloigné de l'offre : l'adapter obligerait à inventer.
const MIN_ADAPT_SCORE = 50

/**
 * Compatibilité CV ↔ offre : score détaillé par l'IA, puis « Adapter mon CV » qui crée une copie
 * adaptée dans Mes CV (aucun fait inventé) et l'ouvre dans l'éditeur.
 */
function CompatibilityPanel({ job, savedCv, onCvAdapted }) {
  const navigate = useNavigate()
  const { userId } = useAuth()
  const flush = useSyncStatus((state) => state.flush)
  const [state, setState] = useState({ status: 'idle', analysis: null, error: '' })
  const [adapt, setAdapt] = useState({ status: 'idle', error: '', title: '' })

  if (!savedCv) return null

  const runTest = async () => {
    setState({ status: 'loading', analysis: null, error: '' })
    try {
      setState({ status: 'done', analysis: await testCompatibility({ cv: savedCv.cv, offer: job }), error: '' })
    } catch (error) {
      setState({ status: 'error', analysis: null, error: error.message })
    }
  }

  const runAdapt = async () => {
    setAdapt({ status: 'loading', error: '', title: '' })
    try {
      const title = `CV – ${job.title}`.slice(0, 70) + ' (adapté)'
      const adaptation = await adaptCvToOffer({ cv: savedCv.cv, offer: job, analysis: state.analysis })
      const adaptedCv = buildAdaptedCv(savedCv.cv, adaptation)
      const newId = await duplicateSavedCv(savedCv, userId, { cv: adaptedCv, title })
      onCvAdapted?.()
      await flush()
      const draft = useCVStore.getState()
      // L'éditeur contient un travail en cours : on ne l'écrase pas, le CV adapté reste dans Mes CV.
      if (draftHasContent(draft)) {
        // Ce qui a changé, pour que l'utilisateur sache quoi relire.
        const changes = [
          adaptedCv.personalInfo.title !== savedCv.cv.personalInfo?.title && `titre : « ${adaptedCv.personalInfo.title} »`,
          'résumé réécrit pour le poste',
          adaptation.experienceRewrites.length && `${adaptation.experienceRewrites.length} expérience${adaptation.experienceRewrites.length > 1 ? 's' : ''} reformulée${adaptation.experienceRewrites.length > 1 ? 's' : ''}`,
          adaptation.addedSkills.length && `compétences ajoutées (prouvées par votre CV) : ${adaptation.addedSkills.join(', ')}`
        ].filter(Boolean)
        setAdapt({ status: 'done', error: '', title, changes })
        return
      }
      // Éditeur vide : le CV adapté s'y ouvre directement pour relecture.
      const adapted = await getSavedCv(newId)
      useCVStore.getState().loadIntoDraft(await prepareSavedCvForEditing(adapted, { userId, previousDraft: draft }))
      await flush()
      navigate('/editeur')
    } catch (error) {
      setAdapt({ status: 'error', error: error.message, title: '' })
    }
  }

  const analysis = state.analysis
  return (
    <section className="job-compat" aria-labelledby="job-compat-title">
      <h4 id="job-compat-title"><Gauge size={16} aria-hidden="true" /> Compatibilité avec « {savedCv.title} »</h4>

      {job.aiReason && state.status === 'idle' && (
        <p className="job-compat-hint">
          <span className={`job-compat-chip is-${scoreTone(job.score)}`}>{job.score}/100</span> {job.aiReason}
        </p>
      )}

      {state.status !== 'done' && (
        <button type="button" className="app-btn app-btn--yellow job-compat-run" onClick={runTest} disabled={state.status === 'loading'}>
          {state.status === 'loading' ? <Loader2 size={16} className="spin-animate" /> : <Gauge size={16} aria-hidden="true" />}
          {state.status === 'loading' ? 'Analyse en cours…' : 'Tester ma compatibilité'}
        </button>
      )}
      {state.status === 'error' && <p className="app-field-error" role="alert">{state.error}</p>}

      {analysis && (
        <div className="job-compat-result">
          <div className="job-compat-head">
            <div className={`job-compat-ring is-${scoreTone(analysis.score)}`} style={{ '--score': analysis.score }} role="img" aria-label={`Compatibilité ${analysis.score} sur 100`}>
              <span>{analysis.score}</span>
            </div>
            <p className="job-compat-summary">{analysis.summary}</p>
          </div>
          {analysis.strengths.length > 0 && (
            <div className="job-compat-list is-good">
              <p><CheckCircle2 size={15} aria-hidden="true" /> Vos atouts pour ce poste</p>
              <ul>{analysis.strengths.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          )}
          {analysis.gaps.length > 0 && (
            <div className="job-compat-list is-gap">
              <p><AlertTriangle size={15} aria-hidden="true" /> Ce que l’offre demande et que votre CV ne montre pas</p>
              <ul>{analysis.gaps.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          )}

          {analysis.score < MIN_ADAPT_SCORE ? (
            <div className="job-compat-blocked" role="status">
              <p><AlertTriangle size={16} aria-hidden="true" /> Adaptation impossible : compatibilité de {analysis.score}/100, sous le minimum de {MIN_ADAPT_SCORE}/100.</p>
              <p>Votre CV est trop éloigné de cette offre pour être adapté honnêtement : il faudrait inventer des expériences ou des compétences. Complétez d’abord votre CV avec les éléments manquants ci-dessus (si vous les avez réellement), ou choisissez une offre plus proche de votre profil.</p>
            </div>
          ) : adapt.status === 'done' ? (
            <div className="job-compat-done" role="status">
              <p className="app-success">
                <CheckCircle2 size={16} aria-hidden="true" /> « {adapt.title} » est prêt dans <Link to="/mes-cv">Mes CV</Link>.
              </p>
              {adapt.changes?.length > 0 && (
                <ul className="job-compat-changes">{adapt.changes.map((change) => <li key={change}>{change}</li>)}</ul>
              )}
            </div>
          ) : (
            <button type="button" className="app-btn app-btn--primary job-compat-adapt" onClick={runAdapt} disabled={adapt.status === 'loading'}>
              {adapt.status === 'loading' ? <Loader2 size={16} className="spin-animate" /> : <Wand2 size={16} aria-hidden="true" />}
              {adapt.status === 'loading' ? 'Création du CV adapté…' : 'Adapter mon CV à cette offre'}
            </button>
          )}
          <p className="job-compat-note">L’adaptation est possible à partir de {MIN_ADAPT_SCORE}/100. Une copie adaptée est créée dans Mes CV ; votre CV d’origine ne change pas. Aucune expérience n’est inventée : relisez-la avant de l’envoyer.</p>
          {adapt.status === 'error' && <p className="app-field-error" role="alert">{adapt.error}</p>}
        </div>
      )}
    </section>
  )
}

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
export default function JobDetailsDialog({ job, isTracked, savedCv, onTrack, onEmail, onClose, onCvAdapted }) {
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

        <CompatibilityPanel job={job} savedCv={savedCv} onCvAdapted={onCvAdapted} />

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
