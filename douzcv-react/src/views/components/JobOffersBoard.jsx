import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Download, GraduationCap, HandPlatter, Info, Loader2, Mail, Plus, RefreshCw, Search, TriangleAlert, X } from 'lucide-react'
import { extractInternship } from '../../controllers/jobDetailsController'
import { buildMatchProfile, normalizeText, scoreOffer } from '../../controllers/jobMatchController'
import { isSmallJob } from '../../controllers/smallJobs'
import { relativeDay } from '../../models/applicationStatuses'
import { appliedOffers } from '../../models/appliedOffers'
import { useAutoSends } from '../../models/autoSendStore'
import { useLangue } from '../../models/langue'
import { useOffers } from '../../models/offersStore'
import AiLogo from './AiLogo'
import JobDetailsDialog from './JobDetailsDialog'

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
  const header = ['Poste', 'Entreprise', 'Ville', 'Publiée le', 'Date limite', 'Email du recruteur', 'Lien']
  const lines = rows.map((job) => [
    job.title, job.company, job.city,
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

// « stage » dans le filtre : les offres de stage, pas toutes celles dont le texte contient ce mot.
const INTERNSHIP_WORDS = /^(?:stages?|stagiaires?|interns?|internships?|alternances?)$/

/** « Déjà postulé » (à la main ou par douzCv) ou « Candidature prévue » par l'envoi automatique. */
function AppliedBadge({ applied }) {
  if (!applied) return null
  if (applied.state === 'queued') return <span className="offer-applied is-queued">Candidature prévue par douzCv</span>
  return <span className="offer-applied"><Check size={13} aria-hidden="true" /> Déjà postulé{applied.auto ? ' par douzCv' : ''}{applied.date ? `, ${relativeDay(applied.date).toLowerCase()}` : ''}</span>
}

/** « aujourd’hui à 08:38 », « hier à 18:05 ». */
const readAt = (at) => {
  const date = new Date(at)
  return `${relativeDay(date.toISOString()).toLowerCase()} à ${date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}

const FILTER_HINT = 'Filtrer : poste, ville, pays…'
/** « Filtrer : » reste en place ; « poste... », « ville... », « pays... » s'écrivent puis s'effacent. Écrit droit dans le champ : la liste d'offres n'est pas redessinée à chaque lettre. */
function typeHint(input) {
  const hint = window.langue?.t(FILTER_HINT) ?? FILTER_HINT
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { input.placeholder = hint; return undefined }
  const cut = hint.indexOf(':') + 1
  const words = hint.slice(cut).replace('…', '').split(',').map((word) => `${word.trim()}...`)
  let [word, size, step, timer] = [0, 0, 1, 0]
  const tick = () => {
    size += step
    input.placeholder = `${hint.slice(0, cut)} ${words[word].slice(0, size)}`
    // Un mot en 1,4 s : écrit en 0,4 s, lu 0,7 s, effacé en 0,2 s, puis 0,1 s de blanc.
    const { length } = words[word]
    let wait = (step > 0 ? 400 : 200) / length
    if (size === length) { step = -1; wait = 700 }
    else if (size === 0) { step = 1; word = (word + 1) % words.length; wait = 100 }
    timer = window.setTimeout(tick, wait)
  }
  tick()
  return () => window.clearTimeout(timer)
}

const EMPTY_CV = { personalInfo: {}, skills: [], experiences: [], education: [], languages: [] }

/**
 * Offres réelles (Cameroun, Afrique, télétravail), comparées au CV choisi pour les candidatures.
 * 1. Correspondance locale immédiate (racines de mots, synonymes).
 * 2. Classement par Gemini (sens du métier) dès qu'il est disponible ; la correspondance locale sert de secours.
 * savedCv : CV de Mes CV choisi pour les candidatures ({ id, title, cv, coverLetter }), undefined pendant son chargement.
 */
export default function JobOffersBoard({ applications, savedCv, onTrack, onEmail, onCvAdapted }) {
  const matchCv = savedCv?.cv || EMPTY_CV
  const { personalInfo, skills, experiences, education } = matchCv
  const { days, jobs, at, loading, error, ranking: aiRanking, aiStatus, keyword, showAll, only, onlyWithEmail, open, load, rank } = useOffers()
  const set = useOffers.setState
  // Offre ouverte dans la fenêtre « Voir les détails »
  const [detailsJob, setDetailsJob] = useState(null)

  const filterRef = useRef(null)
  const langue = useLangue()
  useEffect(() => typeHint(filterRef.current), [langue])
  useEffect(() => { open() }, [open])
  useEffect(() => { if (savedCv && !loading) rank(savedCv) }, [savedCv, jobs, loading, rank])

  const profile = useMemo(() => buildMatchProfile({ personalInfo, skills, experiences, education }), [personalInfo, skills, experiences, education])
  const hasProfile = Boolean(personalInfo.title || skills.length)
  // Candidatures automatiques : l'offre retrouvée ici est signalée, pour ne pas postuler deux fois.
  const { sends, load: loadSends } = useAutoSends()
  useEffect(() => { loadSends().catch((sendsError) => console.warn('[matin]', sendsError.message)) }, [loadSends])
  const applied = useMemo(() => appliedOffers({ applications, sends }), [applications, sends])
  const tracked = useMemo(() => new Set(applications.map((item) => item.url)), [applications])

  const today = new Date().toISOString().slice(0, 10)
  const scored = useMemo(() => jobs
    // Liste gardée d'un autre jour : une offre a pu fermer entre-temps.
    .filter((job) => !job.expiresAt || job.expiresAt.slice(0, 10) >= today)
    .map((job) => {
      const local = scoreOffer(job, profile).score
      const ai = aiRanking?.get(job.id)
      return { ...job, localScore: local, score: ai ? ai.score : local, aiReason: ai?.reason || '', internship: extractInternship(job) }
    })
    .sort((a, b) => b.score - a.score || (b.publishedAt || '').localeCompare(a.publishedAt || '')), [jobs, profile, aiRanking, today])
  // IA : 40/100 et plus = offre pertinente. Correspondance locale : 10 et plus.
  const threshold = aiStatus === 'done' ? 40 : 10
  const matching = scored.filter((job) => job.score >= threshold)

  // Mot-clé : filtre libre sur toutes les offres. Sinon : offres du CV (ou toutes si demandé).
  const words = normalizeText(keyword).split(' ').filter(Boolean)
  const found = words.length
    ? scored.filter((job) => {
        const text = normalizeText(`${job.title} ${job.company} ${job.city} ${job.country || ''} ${job.description || ''}`)
        return words.every((word) => (INTERNSHIP_WORDS.test(word) ? job.internship : text.includes(word)))
      })
    : scored
  // Stages : tous ceux de la recherche, les plus proches du CV en haut.
  const internships = found.filter((job) => job.internship)
  // Petits boulots (nounou, gardien, serveuse…) : tous, même loin du CV, ceux du Cameroun en haut.
  const atHome = (job) => Number(job.country === 'Cameroun')
  const smallJobs = found.filter((job) => isSmallJob(job.title)).sort((a, b) => atHome(b) - atHome(a))
  const isStages = only === 'stages' && internships.length > 0
  const isSmall = only === 'small' && smallJobs.length > 0
  const isAll = !isStages && !isSmall && (showAll || words.length > 0)
  const visible = isStages ? internships : isSmall ? smallJobs : words.length || showAll ? found : matching
  const withEmailCount = visible.filter((job) => job.contactEmails?.length).length
  const rows = onlyWithEmail ? visible.filter((job) => job.contactEmails?.length) : visible

  const isFirstRead = !at && loading
  // CV encore en chargement et rien de classé : ni « 0 offre », ni « complétez votre CV ».
  const isPreparing = isFirstRead || (savedCv === undefined && !aiRanking)
  // Rien à montrer pour l'instant, mais la lecture continue : jamais « 0 offre » avant d'avoir fini.
  const isWaiting = isPreparing || (loading && !rows.length)

  return (
    <section className="offers-board" aria-label="Offres d’emploi">
      <div className="offers-search-panel">
        <div className="offers-search-row">
          <label className="offers-search-field">
            <Search size={19} aria-hidden="true" />
            <span className="sr-only">Filtrer par mot-clé</span>
            <input ref={filterRef} value={keyword} onChange={(event) => set({ keyword: event.target.value })} placeholder={FILTER_HINT} />
            {keyword && (
              <button type="button" className="offers-clear" onClick={() => set({ keyword: '' })} aria-label="Effacer le mot-clé"><X size={16} /></button>
            )}
          </label>
          <div className="offers-periods" role="radiogroup" aria-label="Publiées depuis">
            {PERIODS.map((item) => (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={days === item.value}
                className={`offers-period${days === item.value ? ' is-active' : ''}`}
                onClick={() => load(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="offers-result">
          <p className="offers-result-title" role="status">
            {isWaiting
              ? <><Loader2 size={20} className="spin-animate" aria-hidden="true" /> <span>Nous lisons plus de 50 sites d’emploi en Afrique, environ 30 secondes…</span></>
              : <><strong>{rows.length}</strong> <span>{`${isSmall ? (rows.length > 1 ? 'petits boulots' : 'petit boulot') : rows.length > 1 ? 'offres' : 'offre'}${isStages ? ' de stage' : ''}${words.length ? ` pour « ${keyword} »` : isStages || isSmall ? '' : showAll ? ' en tout' : ' pour votre CV'}`}</span></>}
          </p>
          {at > 0 && (
            <button type="button" className="offers-refresh" onClick={() => load()} disabled={loading} title={`Dernière recherche : ${readAt(at)}`}>
              <RefreshCw className={loading ? 'spin-animate' : undefined} aria-hidden="true" /> {loading ? 'Recherche…' : 'Actualiser'}
            </button>
          )}
          {!isWaiting && loading && <p className="offers-result-note" role="status">Voici les offres déjà trouvées. Nous relisons les sites, 30 secondes au plus…</p>}
          {!isPreparing && !loading && (aiStatus !== 'idle' || !hasProfile) && (
            <p className={`offers-result-note${aiStatus === 'error' ? ' is-warning' : ''}`} role="status">
              {!hasProfile && savedCv !== undefined ? 'Complétez votre CV pour voir les offres qui vous correspondent.'
                : <><AiLogo size={20} /> <span>{aiStatus === 'loading' ? 'L’IA compare chaque annonce à votre CV…' : aiStatus === 'error' ? 'L’IA ne répond pas : tri par mots-clés, moins précis.' : 'Triées par l’IA : les plus proches de votre métier sont en haut.'}</span></>}
            </p>
          )}
        </div>

        {!isPreparing && (
          <div className="offers-tools">
            {(!words.length || internships.length > 0 || smallJobs.length > 0) && (
              <div className="offers-scope" role="group" aria-label="Offres affichées">
                {!words.length && <button type="button" aria-pressed={!isStages && !isSmall && !isAll} onClick={() => set({ only: '', showAll: false })}>Pour mon CV <b>{matching.length}</b></button>}
                <button type="button" aria-pressed={isAll} onClick={() => set(words.length ? { only: '' } : { only: '', showAll: true })}>Toutes <b>{found.length}</b></button>
                {internships.length > 0 && <button type="button" aria-pressed={isStages} onClick={() => set({ only: 'stages' })}><GraduationCap size={14} aria-hidden="true" /> Stages <b>{internships.length}</b></button>}
                {smallJobs.length > 0 && <button type="button" aria-pressed={isSmall} onClick={() => set({ only: 'small' })}><HandPlatter size={14} aria-hidden="true" /> Petits boulots <b>{smallJobs.length}</b></button>}
              </div>
            )}
            <button
              type="button"
              className={`offers-chip${onlyWithEmail ? ' is-active' : ''}`}
              aria-pressed={onlyWithEmail}
              onClick={() => set({ onlyWithEmail: !onlyWithEmail })}
            >
              <Mail size={14} aria-hidden="true" /> Avec email ({withEmailCount})
            </button>
            <button type="button" className="offers-chip" onClick={() => downloadOffersForExcel(rows)} disabled={!rows.length}>
              <Download size={14} aria-hidden="true" /> <span>Télécharger <span className="offers-chip-format">(Excel)</span></span>
            </button>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="offers-error">
          <TriangleAlert size={18} aria-hidden="true" /> <span>{error}</span>
          <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => load()} disabled={loading}>Réessayer</button>
        </p>
      )}

      <div className="offers-table-wrap">
        <table className="offers-table">
          <thead>
            <tr>
              <th scope="col">Poste</th>
              <th scope="col">Entreprise</th>
              <th scope="col">Ville</th>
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
                  {job.internship && <span className="offers-for-you offers-stage">{job.internship.paid ? 'Stage rémunéré' : job.internship.paid === false ? 'Stage non rémunéré' : 'Stage'}</span>}
                  <AppliedBadge applied={applied.get(job.url)} />
                </td>
                <td data-label="Entreprise">{job.company || '—'}</td>
                <td data-label="Ville">{[...new Set([job.city, job.country])].filter((place) => place && place !== 'Cameroun').join(', ') || 'Cameroun'}</td>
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
        {isWaiting && !rows.length && <div className="offers-skeleton" aria-hidden="true"><i /><i /><i /></div>}
        {!isWaiting && !error && !rows.length && (
          <div className="offers-empty">
            {onlyWithEmail && visible.length > 0
              ? <p>Aucune de ces offres ne donne l’e-mail du recruteur.</p>
              : words.length
              ? <p>Aucune offre ne contient « {keyword} » sur cette période.</p>
              : <>
                  <p>Aucune offre ne correspond encore à votre CV sur cette période.</p>
                  <p>Vérifiez votre titre professionnel et vos compétences dans l’éditeur, choisissez une période plus longue, ou parcourez toutes les offres.</p>
                  {!showAll && scored.length > 0 && <button type="button" className="offers-track-btn" onClick={() => set({ showAll: true })}>Voir toutes les offres ({scored.length})</button>}
                </>}
          </div>
        )}
      </div>
      {detailsJob && (
        <JobDetailsDialog
          job={scored.find((job) => job.id === detailsJob.id) || detailsJob}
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
