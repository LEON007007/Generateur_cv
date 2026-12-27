import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Download, Info, Loader2, Mail, Plus, RefreshCw, Search, Sparkles, X } from 'lucide-react'
import { fetchJobOffers } from '../../controllers/jobSearchController'
import { buildMatchProfile, normalizeText, scoreOffer } from '../../controllers/jobMatchController'
import { relativeDay } from '../../models/applicationStatuses'
import { appliedOffers } from '../../models/appliedOffers'
import { listAutoSends } from '../../controllers/matinController'
import JobDetailsDialog from './JobDetailsDialog'
import { rankOffersWithAi } from '../../controllers/aiJobMatchController'

const PERIODS = [
  { value: 1, label: '24 h' },
  { value: 7, label: '7 jours' },
  { value: 21, label: '21 jours' },
  { value: 30, label: '30 jours' }
]

/**
 * Télécharge les offres affichées dans un fichier CSV qui s'ouvre directement dans Excel
 * (séparateur « ; » et encodage UTF-8 avec BOM pour les accents).
 */
function downloadOffersForExcel(rows) {
  const cell = (value) => `"${String(value ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`
  const header = ['Poste', 'Entreprise', 'Ville', 'Source', 'Publiée le', 'Date limite', 'Email du recruteur', 'Lien']
  const lines = rows.map((job) => [
    job.title, job.company, job.city, job.source,
    job.publishedAt ? new Date(`${job.publishedAt}T00:00:00`).toLocaleDateString('fr-FR') : '',
    job.expiresAt ? new Date(`${job.expiresAt}T00:00:00`).toLocaleDateString('fr-FR') : '',
    (job.contactEmails || []).join(', '), job.url
  ].map(cell).join(';'))
  const csv = '﻿' + [header.map(cell).join(';'), ...lines].join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: `offres-emploi-${new Date().toISOString().slice(0, 10)}.csv` })
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** « Déjà postulé » (à la main ou par douzCv) ou « Candidature prévue » par l'envoi automatique. */
function AppliedBadge({ applied }) {
  if (!applied) return null
  if (applied.state === 'queued') return <span className="offer-applied is-queued">Candidature prévue par douzCv</span>
  return <span className="offer-applied"><Check size={13} aria-hidden="true" /> Déjà postulé{applied.auto ? ' par douzCv' : ''}{applied.date ? `, ${relativeDay(applied.date).toLowerCase()}` : ''}</span>
}

const EMPTY_CV = { personalInfo: {}, skills: [], experiences: [], education: [], languages: [] }

/**
 * Offres réelles (Cameroun, Afrique, télétravail), comparées au CV choisi pour les candidatures.
 * 1. Correspondance locale immédiate (racines de mots, synonymes).
 * 2. Classement par Gemini (sens du métier) dès qu'il est disponible ; la correspondance locale sert de secours.
 * savedCv : CV de Mes CV choisi pour les candidatures ({ id, title, cv, coverLetter }).
 */
export default function JobOffersBoard({ applications, savedCv, onTrack, onEmail, onCvAdapted }) {
  const matchCv = savedCv?.cv || EMPTY_CV
  const { personalInfo, skills, experiences, education } = matchCv
  const [days, setDays] = useState(7)
  // Classement IA : Map id → { score, reason } ; état 'idle' | 'loading' | 'done' | 'error'
  const [aiRanking, setAiRanking] = useState(null)
  const [aiStatus, setAiStatus] = useState('idle')
  const [keyword, setKeyword] = useState('')
  const [showAll, setShowAll] = useState(false)
  // Offre ouverte dans la fenêtre « Voir les détails »
  const [detailsJob, setDetailsJob] = useState(null)
  const [onlyWithEmail, setOnlyWithEmail] = useState(false)
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async (period) => {
    setLoading(true)
    setError('')
    try {
      setJobs(await fetchJobOffers({ days: period }))
    } catch (loadError) {
      setError(loadError.message || 'Recherche indisponible pour le moment.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load(days) }, [days, load])

  const profile = useMemo(() => buildMatchProfile({ personalInfo, skills, experiences, education }), [personalInfo, skills, experiences, education])
  const profileLabel = [personalInfo.title, ...skills.slice(0, 3)].filter(Boolean).join(' · ')
  // Candidatures automatiques : l'offre retrouvée ici est signalée, pour ne pas postuler deux fois.
  const [sends, setSends] = useState([])
  useEffect(() => { listAutoSends().then(setSends, (sendsError) => console.warn('[matin]', sendsError.message)) }, [])
  const applied = useMemo(() => appliedOffers({ applications, sends }), [applications, sends])
  const tracked = useMemo(() => new Set(applications.map((item) => item.url)), [applications])

  // Classement IA à chaque nouvelle liste d'offres (un seul appel Gemini, mis en cache).
  useEffect(() => {
    if (!savedCv || !jobs.length || loading) {
      setAiStatus('idle')
      return undefined
    }
    let cancelled = false
    setAiStatus('loading')
    rankOffersWithAi({ cv: savedCv.cv, cvKey: `${savedCv.id}:${savedCv.updatedAt}`, offers: jobs })
      .then((ranking) => { if (!cancelled) { setAiRanking(ranking); setAiStatus('done') } })
      .catch((rankError) => {
        console.warn('[offres] Classement IA indisponible :', rankError.message)
        if (!cancelled) { setAiRanking(null); setAiStatus('error') }
      })
    return () => { cancelled = true }
  }, [savedCv, jobs, loading])

  const scored = useMemo(() => jobs
    .map((job) => {
      const local = scoreOffer(job, profile).score
      const ai = aiRanking?.get(job.id)
      return { ...job, localScore: local, score: ai ? ai.score : local, aiReason: ai?.reason || '' }
    })
    .sort((a, b) => b.score - a.score || (b.publishedAt || '').localeCompare(a.publishedAt || '')), [jobs, profile, aiRanking])
  // IA : 40/100 et plus = offre pertinente. Correspondance locale : 10 et plus.
  const threshold = aiStatus === 'done' ? 40 : 10
  const matching = scored.filter((job) => job.score >= threshold)

  // Mot-clé : filtre libre sur toutes les offres. Sinon : offres du CV (ou toutes si demandé).
  const words = normalizeText(keyword).split(' ').filter(Boolean)
  const visible = words.length
    ? scored.filter((job) => {
        const text = normalizeText(`${job.title} ${job.company} ${job.city} ${job.country || ''} ${job.description || ''}`)
        return words.every((word) => text.includes(word))
      })
    : showAll ? scored : matching
  const withEmailCount = visible.filter((job) => job.contactEmails?.length).length
  const rows = onlyWithEmail ? visible.filter((job) => job.contactEmails?.length) : visible

  return (
    <section className="offers-board" aria-label="Offres d’emploi">
      <div className="offers-search-panel">
        <div className="offers-search-row">
          <label className="offers-search-field">
            <Search size={19} aria-hidden="true" />
            <span className="sr-only">Filtrer par mot-clé</span>
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Filtrer : poste, ville, pays…" />
            {keyword && (
              <button type="button" className="offers-clear" onClick={() => setKeyword('')} aria-label="Effacer le mot-clé"><X size={16} /></button>
            )}
          </label>
          <div className="offers-periods" role="radiogroup" aria-label="Publiées depuis">
            {PERIODS.map((period) => (
              <button
                key={period.value}
                type="button"
                role="radio"
                aria-checked={days === period.value}
                className={`offers-period${days === period.value ? ' is-active' : ''}`}
                onClick={() => setDays(period.value)}
              >
                {period.label}
              </button>
            ))}
          </div>
          <button type="button" className="offers-refresh" onClick={() => load(days)} disabled={loading} title="Actualiser les offres">
            {loading ? <Loader2 size={17} className="spin-animate" aria-hidden="true" /> : <RefreshCw size={17} aria-hidden="true" />}
            <span className="sr-only">Actualiser</span>
          </button>
        </div>
        <p className="offers-profile">
          <Sparkles size={15} aria-hidden="true" />
          <span>
            {profileLabel
              ? <>Mots-clés de votre CV : <strong>{profileLabel}</strong></>
              : 'Complétez votre CV pour voir les offres qui vous correspondent.'}
          </span>
        </p>
        {/* État du classement par l'IA */}
        {aiStatus === 'loading' && (
          <p className="offers-ai-status is-loading" role="status"><Loader2 size={14} className="spin-animate" aria-hidden="true" /> L’IA classe les offres selon votre CV…</p>
        )}
        {aiStatus === 'done' && (
          <p className="offers-ai-status is-done" role="status"><Sparkles size={14} aria-hidden="true" /> Offres classées par l’IA selon le sens de votre métier</p>
        )}
        {aiStatus === 'error' && (
          <p className="offers-ai-status is-error" role="status">Classement IA indisponible pour le moment : correspondance par mots-clés.</p>
        )}
      </div>

      <div className="offers-bar">
      <div className="offers-results">
        <div className="offers-results-count" role="status">
          {loading ? (
            <span>Lecture des sites d’emploi du Cameroun et des pays voisins…</span>
          ) : (
            <>
              <strong>{rows.length}</strong>
              <span>
                offre{rows.length > 1 ? 's' : ''}{onlyWithEmail && ' avec e-mail'}
                {words.length ? ` pour « ${keyword} »` : showAll ? ` publiée${rows.length > 1 ? 's' : ''}` : ' pour votre CV'}
                <small>sur {scored.length} publiées en {PERIODS.find((p) => p.value === days)?.label}</small>
              </span>
            </>
          )}
        </div>
        {!loading && !words.length && (
          <div className="offers-scope" role="group" aria-label="Offres affichées">
            <button type="button" aria-pressed={!showAll} onClick={() => setShowAll(false)}>Pour mon CV <b>{matching.length}</b></button>
            <button type="button" aria-pressed={showAll} onClick={() => setShowAll(true)}>Toutes <b>{scored.length}</b></button>
          </div>
        )}
      </div>
      <div className="offers-tools">
        <button
          type="button"
          className={`offers-chip${onlyWithEmail ? ' is-active' : ''}`}
          aria-pressed={onlyWithEmail}
          onClick={() => setOnlyWithEmail((value) => !value)}
        >
          <Mail size={14} aria-hidden="true" /> Avec email ({withEmailCount})
        </button>
        <button type="button" className="offers-chip" onClick={() => downloadOffersForExcel(rows)} disabled={!rows.length}>
          <Download size={14} aria-hidden="true" /> Télécharger (Excel)
        </button>
      </div>
      </div>
      {error && <p role="alert" className="application-error">{error}</p>}

      <div className="offers-table-wrap">
        <table className="offers-table">
          <thead>
            <tr>
              <th scope="col">Poste</th>
              <th scope="col">Entreprise</th>
              <th scope="col">Ville</th>
              <th scope="col">Source</th>
              <th scope="col">Publiée</th>
              <th scope="col"><Mail size={15} aria-hidden="true" /><span className="sr-only">Email du recruteur</span></th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((job) => (
              <tr key={job.id}>
                <td data-label="Poste" className="offers-title-cell">
                  <a href={job.url} target="_blank" rel="noreferrer" title="Ouvrir l’annonce">{job.title}</a>
                  {job.score >= (aiStatus === 'done' ? 60 : 40) && <span className="offers-for-you" title={job.aiReason || undefined}>Pour vous</span>}
                  <AppliedBadge applied={applied.get(job.url)} />
                </td>
                <td data-label="Entreprise">{job.company || '—'}</td>
                <td data-label="Ville">{[...new Set([job.city, job.country])].filter((place) => place && place !== 'Cameroun').join(', ') || 'Cameroun'}</td>
                <td data-label="Source"><span className="offers-source">{job.source}</span></td>
                <td data-label="Publiée" className="offers-date">{job.publishedAt ? relativeDay(job.publishedAt) : '—'}</td>
                <td data-label="Email">
                  {job.contactEmails?.length ? (
                    <button type="button" className="offers-mail-btn" onClick={() => onEmail(job)} title={applied.get(job.url)?.state === 'sent' ? `Déjà postulé : écrire de nouveau à ${job.contactEmails[0]}` : `Écrire à ${job.contactEmails[0]}`}>
                      <Mail size={16} aria-hidden="true" /><span className="sr-only">Écrire à {job.contactEmails[0]}</span>
                    </button>
                  ) : <span className="offers-no-mail">—</span>}
                </td>
                <td data-label="Actions" className="offers-actions">
                  {tracked.has(job.url)
                    ? <span className="offers-tracked"><Check size={15} aria-hidden="true" /> Suivie</span>
                    : <button type="button" className="offers-track-btn" onClick={() => onTrack(job)}><Plus size={15} aria-hidden="true" /> Suivre</button>}
                  <button type="button" className="offers-details-btn" onClick={() => setDetailsJob(job)}>
                    <Info size={15} aria-hidden="true" /> <span className="offers-details-long">Voir les détails</span><span className="offers-details-short">Détails</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && !rows.length && <div className="offers-skeleton" aria-hidden="true"><i /><i /><i /></div>}
        {!loading && !rows.length && (
          <div className="offers-empty">
            {words.length
              ? <p>Aucune offre ne contient « {keyword} » sur cette période.</p>
              : <>
                  <p>Aucune offre ne correspond encore à votre CV sur cette période.</p>
                  <p>Vérifiez votre titre professionnel et vos compétences dans l’éditeur, choisissez une période plus longue, ou parcourez toutes les offres.</p>
                  {!showAll && scored.length > 0 && <button type="button" className="offers-track-btn" onClick={() => setShowAll(true)}>Voir toutes les offres ({scored.length})</button>}
                </>}
          </div>
        )}
      </div>
      {detailsJob && (
        <JobDetailsDialog
          job={detailsJob}
          isTracked={tracked.has(detailsJob.url)}
          applied={applied.get(detailsJob.url)}
          savedCv={savedCv}
          onCvAdapted={onCvAdapted}
          onTrack={(job) => onTrack(job)}
          onEmail={(job) => { setDetailsJob(null); onEmail(job) }}
          onClose={() => setDetailsJob(null)}
        />
      )}
    </section>
  )
}
