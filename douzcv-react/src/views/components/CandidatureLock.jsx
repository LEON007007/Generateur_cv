import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Loader2, PencilLine } from 'lucide-react'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import CvThumbnail from './CvThumbnail'

/** Un CV de « Mes CV » : son aperçu, son nom, puis « Utiliser ce CV » ou ce qu'il reste à remplir. */
function CvChoice({ savedCv, disabled, isBusy, onSelect }) {
  const { complete, percent, checks } = getCvCompleteness(savedCv.cv)
  const { firstName, lastName, title } = savedCv.cv.personalInfo || {}

  return (
    <article className="cv-lock-card">
      <div className="cv-lock-thumb"><CvThumbnail cv={savedCv.cv} /></div>
      <div className="cv-lock-text">
        <h2 translate="no">{savedCv.title}</h2>
        <p translate="no">{[`${firstName || ''} ${lastName || ''}`.trim(), title].filter(Boolean).join(' · ')}</p>
        <span className={`cv-lock-state${complete ? ' is-ready' : ''}`}>
          {complete ? <><Check size={14} strokeWidth={3} aria-hidden="true" /> CV complet</> : `Rempli à ${percent} %`}
        </span>
        {!complete && (
          <div className="cv-lock-missing">
            <p>Il manque :</p>
            <ul>{checks.filter((check) => !check.ok).map((check) => <li key={check.id}>{check.label}</li>)}</ul>
          </div>
        )}
      </div>
      {complete
        ? <button type="button" className="app-btn app-btn--yellow" onClick={() => onSelect(savedCv)} disabled={disabled}>{isBusy ? <><Loader2 size={17} className="spin-animate" aria-hidden="true" /> Un instant…</> : 'Utiliser ce CV'}</button>
        : <Link to="/mes-cv" className="app-btn"><PencilLine size={16} aria-hidden="true" /> Compléter ce CV</Link>}
    </article>
  )
}

/**
 * Écran d'entrée de l'espace Candidatures, tant qu'aucun CV de Mes CV n'est choisi.
 * savedCvs : liste de Mes CV (null pendant le chargement).
 */
export default function CandidatureLock({ savedCvs, error, onSelect }) {
  const [busyId, setBusyId] = useState(null)
  const isReady = (savedCvs || []).some((savedCv) => getCvCompleteness(savedCv.cv).complete)

  const handleSelect = async (savedCv) => {
    setBusyId(savedCv.id)
    if (!await onSelect(savedCv)) setBusyId(null)
  }

  return (
    <main className="cv-lock-page" aria-labelledby="cv-lock-title">
      <header className="cv-lock-hero">
        <svg className="cv-lock-icon" viewBox="0 0 64 72" aria-hidden="true">
          <path d="M18 34V22a14 14 0 0 1 28 0v12" fill="none" stroke="#0B1320" strokeWidth="6" strokeLinecap="round" />
          <rect x="6" y="30" width="52" height="38" rx="11" fill="#FFE14D" />
          <circle cx="32" cy="46" r="4.5" fill="#0B1320" />
          <path d="M32 47v8" stroke="#0B1320" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
        <h1 id="cv-lock-title">{savedCvs && !isReady ? 'Il vous faut d’abord un CV complet' : 'Choisissez le CV qui postule'}</h1>
        <p>{savedCvs && !isReady ? 'Dès qu’un de vos CV est complet, les offres et vos candidatures s’ouvrent ici.' : 'Il sera joint à vos candidatures. Vous pourrez en changer quand vous voulez.'}</p>
      </header>

      <section className="cv-lock-picker" aria-label="Mes CV">
        {error && <p className="cv-lock-error" role="alert">{error}</p>}
        {savedCvs === null ? (
          <p className="cv-lock-empty" role="status"><Loader2 size={18} className="spin-animate" aria-hidden="true" /> Chargement de vos CV…</p>
        ) : savedCvs.length === 0 ? (
          <div className="cv-lock-empty">
            <p>Vous n’avez pas encore de CV enregistré. Remplissez-le dans l’éditeur, puis touchez « Enregistrer ».</p>
            <Link to="/editeur" className="app-btn app-btn--yellow"><PencilLine size={16} aria-hidden="true" /> Ouvrir l’éditeur</Link>
          </div>
        ) : (
          savedCvs.map((savedCv) => (
            <CvChoice key={savedCv.id} savedCv={savedCv} disabled={busyId !== null} isBusy={busyId === savedCv.id} onSelect={handleSelect} />
          ))
        )}
      </section>
    </main>
  )
}
