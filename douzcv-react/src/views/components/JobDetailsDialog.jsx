import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@clerk/react'
import {
  AlertTriangle, Award, Banknote, Briefcase, Building2, CalendarClock, CalendarDays, Check, CheckCircle2, Clock, ExternalLink, FileSignature,
  Gauge, GraduationCap, Handshake, Hourglass, ListChecks, Loader2, Mail, MapPin, Plus, Target, UserCheck, Users
} from 'lucide-react'
import { extractJobDetails } from '../../controllers/jobDetailsController'
import { adaptCvToOffer, buildAdaptedCv, testCompatibility } from '../../controllers/aiJobMatchController'
import { generateLetterForOffer } from '../../controllers/coverLetterController'
import { draftHasContent, duplicateSavedCv, getSavedCv, openSavedCvInDraft } from '../../controllers/savedCvController'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import AppDialog from './AppDialog'
import AiLogo from './AiLogo'

const scoreTone = (score) => (score >= 70 ? 'high' : score >= 45 ? 'medium' : 'low')

// En dessous de ce score, le CV est trop éloigné de l'offre : l'adapter obligerait à inventer.
const MIN_ADAPT_SCORE = 50

/**
 * Compatibilité CV ↔ offre : score détaillé par l'IA, puis « Adapter mon CV » (copie adaptée dans Mes CV,
 * ouverte dans l'éditeur, aucun fait inventé) et « Créer la lettre de motivation » (remplie depuis l'offre).
 */
function CompatibilityPanel({ job, savedCv, onCvAdapted }) {
  const navigate = useNavigate()
  const { userId } = useAuth()
  const flush = useSyncStatus((state) => state.flush)
  const [state, setState] = useState({ status: 'idle', analysis: null, error: '' })
  const [adapt, setAdapt] = useState({ status: 'idle', error: '', savedCv: null, inEditor: false })
  const [letter, setLetter] = useState({ status: 'idle', error: '' })
  // Le CV en cours n'a pas pu être rangé dans Mes CV : on demande avant de le remplacer.
  const [blocked, setBlocked] = useState(null)

  if (!savedCv) return null

  const runTest = async () => {
    setState({ status: 'loading', analysis: null, error: '' })
    try {
      setState({ status: 'done', analysis: await testCompatibility({ cv: savedCv.cv, offer: job }), error: '' })
    } catch (error) {
      setState({ status: 'error', analysis: null, error: error.message })
    }
  }

  // Met `target` dans l'éditeur sans perdre le CV en cours, puis lance `then`. Renvoie false si l'utilisateur doit choisir.
  const putInEditor = async (target, then, onCancel) => {
    await flush()
    const draft = useCVStore.getState()
    if (draft.editingSavedCvId !== target.id) {
      if (!draftHasContent(draft)) {
        await openSavedCvInDraft(target, { userId })
      } else {
        try {
          await openSavedCvInDraft(target, { userId, saveDraftFirst: true })
        } catch (error) {
          if (error.step !== 'save') throw error
          setBlocked({ target, then, onCancel, message: error.message })
          return false
        }
      }
    }
    then()
    await flush()
    return true
  }

  const replaceAnyway = async () => {
    const { target, then, onCancel } = blocked
    setBlocked(null)
    try {
      await openSavedCvInDraft(target, { userId })
      then()
      await flush()
    } catch (error) {
      onCancel(error.message)
    }
  }

  const cancelReplace = () => {
    blocked.onCancel('')
    setBlocked(null)
  }

  const runAdapt = async () => {
    setAdapt({ status: 'loading', error: '', savedCv: null, inEditor: false })
    try {
      const title = `CV – ${job.title}`.slice(0, 70) + ' (adapté)'
      const adaptation = await adaptCvToOffer({ cv: savedCv.cv, offer: job, analysis: state.analysis })
      const newId = await duplicateSavedCv(savedCv, userId, { cv: buildAdaptedCv(savedCv.cv, adaptation), title })
      onCvAdapted?.()
      const adapted = await getSavedCv(newId)
      // La copie existe dans Mes CV même si l'utilisateur refuse ensuite de remplacer l'éditeur.
      setAdapt({ status: 'loading', error: '', savedCv: adapted, inEditor: false })
      await putInEditor(
        adapted,
        () => setAdapt((current) => ({ ...current, inEditor: true })),
        (message) => setAdapt((current) => ({ ...current, error: message }))
      )
      setAdapt((current) => ({ ...current, status: 'done' }))
    } catch (error) {
      setAdapt((current) => ({ ...current, status: current.savedCv ? 'done' : 'error', error: error.message }))
    }
  }

  const runLetter = async () => {
    setLetter({ status: 'loading', error: '' })
    const target = adapt.savedCv || savedCv
    try {
      // Lettre rédigée avant de toucher à l'éditeur : une erreur d'IA ne change rien.
      const fields = await generateLetterForOffer({ ...target.cv, coverLetter: target.coverLetter }, job)
      const done = await putInEditor(
        target,
        () => {
          useCVStore.getState().mergeCoverLetter(fields)
          navigate('/lettre-motivation')
        },
        (message) => setLetter({ status: 'idle', error: message })
      )
      if (!done) setLetter({ status: 'idle', error: '' })
    } catch (error) {
      setLetter({ status: 'idle', error: error.message })
    }
  }

  const analysis = state.analysis
  const busy = adapt.status === 'loading' || letter.status === 'loading'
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
          {state.status === 'loading' ? <Loader2 size={16} className="spin-animate" /> : <AiLogo size={20} />}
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
              {adapt.inEditor ? (
                <p className="app-success">
                  <CheckCircle2 size={16} aria-hidden="true" /> « {adapt.savedCv.title} » est ouvert dans l’éditeur.{' '}
                  <Link to="/editeur">Voir mon CV adapté</Link>
                </p>
              ) : (
                <p className="app-success">
                  <CheckCircle2 size={16} aria-hidden="true" /> « {adapt.savedCv.title} » est prêt dans <Link to="/mes-cv">Mes CV</Link>.
                </p>
              )}
            </div>
          ) : (
            <button type="button" className="app-btn app-btn--primary job-compat-adapt" onClick={runAdapt} disabled={busy}>
              {adapt.status === 'loading' ? <Loader2 size={16} className="spin-animate" /> : <AiLogo size={20} />}
              {adapt.status === 'loading' ? 'Création du CV adapté…' : 'Adapter mon CV à cette offre'}
            </button>
          )}
          {adapt.error && <p className="app-field-error" role="alert">{adapt.error}</p>}

          <button type="button" className="app-btn app-btn--ghost job-compat-letter" onClick={runLetter} disabled={busy || Boolean(blocked)}>
            {letter.status === 'loading' ? <Loader2 size={16} className="spin-animate" /> : <AiLogo size={20} />}
            {letter.status === 'loading' ? 'Rédaction de la lettre…' : 'Créer la lettre de motivation'}
          </button>
          {letter.error && <p className="app-field-error" role="alert">{letter.error}</p>}

          {blocked && (
            <div className="job-compat-blocked" role="alert">
              <p><AlertTriangle size={16} aria-hidden="true" /> Le CV en cours dans l’éditeur n’a pas pu être rangé dans Mes CV : {blocked.message}</p>
              <p>Le remplacer quand même effacera ses modifications non enregistrées.</p>
              <div className="job-compat-actions">
                <button type="button" className="app-btn app-btn--ghost" onClick={cancelReplace}>Annuler</button>
                <button type="button" className="app-btn app-btn--danger" onClick={replaceAnyway}>Remplacer quand même</button>
              </div>
            </div>
          )}

          <p className="job-compat-note">L’adaptation est possible à partir de {MIN_ADAPT_SCORE}/100. Une copie adaptée est créée dans Mes CV et ouverte dans l’éditeur ; votre CV d’origine ne change pas. La lettre reprend le poste, l’entreprise et le destinataire indiqués dans l’annonce. Aucune expérience n’est inventée : relisez avant d’envoyer.</p>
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

/** Stage : rémunération et durée d'abord. Ce que l'annonce ne dit pas est écrit tel quel, pour que la personne le demande. */
function InternshipFacts({ internship }) {
  const { isList, kind, paid, amount, duration, start, rhythm, hiring, certificate } = internship
  const pay = paid === null ? 'Non précisé : demandez au recruteur' : !paid ? 'Non' : amount ? `Oui : ${amount}` : 'Oui, montant non précisé'
  return (
    <section className="job-internship" aria-labelledby="job-internship-title">
      <h4 id="job-internship-title"><GraduationCap size={18} aria-hidden="true" /> Le stage</h4>
      {isList
        ? <p>Cette annonce regroupe plusieurs stages. Ouvrez-la pour voir la rémunération et la durée de chacun.</p>
        : (
          <div className="job-facts">
            <Fact icon={Banknote} label="Rémunéré ?" value={pay} tone={paid === null ? 'unknown' : paid ? 'paid' : 'unpaid'} />
            <Fact icon={Hourglass} label="Période" value={duration || 'Non précisée'} tone={duration ? undefined : 'unknown'} />
            <Fact icon={CalendarDays} label="Début" value={start} />
            <Fact icon={FileSignature} label="Type de stage" value={kind} />
            <Fact icon={Clock} label="Rythme" value={rhythm} />
            <Fact icon={Handshake} label="Après le stage" value={hiring && 'Embauche possible'} />
            <Fact icon={Award} label="Attestation" value={certificate && 'Remise à la fin'} />
          </div>
        )}
    </section>
  )
}

/**
 * Fenêtre « Voir les détails » d'une offre : poste, entreprise, dates, expérience demandée,
 * niveau d'études, missions, profil recherché, et actions (suivre, postuler, annonce).
 */
export default function JobDetailsDialog({ job, isTracked, applied, savedCv, onTrack, onEmail, onClose, onCvAdapted }) {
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
              <Mail size={16} aria-hidden="true" /> {applied?.state === 'sent' ? 'Écrire de nouveau' : 'Postuler par e-mail'}
            </button>
          )}
        </div>
      )}
    >
      <article className="job-details">
        {applied && (
          <p className="job-applied-notice" role="status">
            {applied.state === 'queued'
              ? 'douzCv a prévu de postuler à cette offre aujourd’hui. Pour l’éviter, retirez-la dans l’onglet « Envoi automatique ».'
              : `Vous avez déjà postulé à cette offre${applied.date ? ` le ${formatDate(applied.date)}` : ''}${applied.auto ? ', par l’envoi automatique' : ''}. Le message est dans l’onglet « E-mails ».`}
          </p>
        )}
        <header className="job-details-head">
          <div className="job-details-tags">
            {(details.internship || job.contractType) && <span className="job-tag is-contract">{details.internship ? 'Stage' : job.contractType}</span>}
            {job.score >= 40 && <span className="job-tag is-match">Pour vous</span>}
          </div>
          <h3 className="job-details-title">{job.title}</h3>
          {job.company && <p className="job-details-company"><Building2 size={15} aria-hidden="true" /> {job.company}</p>}
        </header>

        {details.internship && <InternshipFacts internship={details.internship} />}

        <div className="job-facts">
          <Fact icon={MapPin} label="Lieu" value={[job.city, job.country && job.country !== job.city ? job.country : ''].filter(Boolean).join(', ')} />
          <Fact icon={CalendarDays} label="Publiée le" value={formatDate(job.publishedAt)} />
          <Fact icon={CalendarClock} label="Date limite" value={deadline} tone={remaining !== null && remaining <= 3 ? 'urgent' : undefined} />
          <Fact icon={Briefcase} label="Expérience demandée" value={details.experience?.label} tone="highlight" />
          <Fact icon={GraduationCap} label="Niveau d’études" value={details.education} />
          <Fact icon={Users} label="Postes à pourvoir" value={details.positions ? `${details.positions} postes` : ''} />
          <Fact icon={FileSignature} label="Contrat" value={details.internship ? '' : job.contractType} />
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
