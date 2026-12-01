import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, X, PencilLine, FileText, ArrowRight, Files, Loader2 } from 'lucide-react'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'

// Carte d'un CV de « Mes CV » : progression et bouton de sélection.
function CvChoice({ savedCv, disabled, onSelect, onShake }) {
  const completeness = getCvCompleteness(savedCv.cv)
  const info = savedCv.cv.personalInfo || {}
  const displayName = `${info.firstName || ''} ${info.lastName || ''}`.trim() || 'CV sans nom'

  return (
    <article className={`cv-lock-card${completeness.complete ? ' is-ready' : ''}`}>
      <span className="cv-lock-pin" aria-hidden="true" />
      <div className="cv-lock-card-top">
        <span className="cv-lock-card-icon" aria-hidden="true"><FileText size={22} /></span>
        <div className="cv-lock-card-id">
          <h3>{savedCv.title}</h3>
          <p>{displayName} · {info.title || 'Titre professionnel à préciser'} · modèle {savedCv.cv.selectedTemplate}</p>
        </div>
        <span className={`cv-lock-status${completeness.complete ? ' is-ready' : ''}`}>
          {completeness.complete ? 'COMPLET' : `${completeness.percent} %`}
        </span>
      </div>

      <div className="cv-lock-progress" role="progressbar" aria-label={`Progression de ${savedCv.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={completeness.percent}>
        <span style={{ width: `${completeness.percent}%` }} />
      </div>

      {!completeness.complete && (
        <ul className="cv-lock-checks">
          {completeness.checks.map((check) => (
            <li key={check.id} className={check.ok ? 'is-ok' : 'is-missing'}>
              {check.ok ? <Check size={15} aria-hidden="true" /> : <X size={15} aria-hidden="true" />}
              <span>{check.label}</span>
              <span className="sr-only">{check.ok ? ' : complété' : ' : manquant'}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="cv-lock-actions">
        <button
          type="button"
          className="cv-lock-select"
          onClick={() => (completeness.complete ? onSelect(savedCv) : onShake())}
          aria-disabled={!completeness.complete}
          disabled={disabled}
        >
          {completeness.complete ? 'Utiliser ce CV' : 'CV incomplet'} <ArrowRight size={17} aria-hidden="true" />
        </button>
        {!completeness.complete && (
          <Link to="/mes-cv" className="cv-lock-edit"><PencilLine size={16} aria-hidden="true" />Compléter dans Mes CV</Link>
        )}
      </div>
    </article>
  )
}

/**
 * Écran verrouillé de l'espace Candidatures : l'utilisateur choisit un CV complet dans Mes CV.
 * savedCvs : liste de Mes CV (null pendant le chargement).
 */
export default function CandidatureLock({ savedCvs, error, onSelect }) {
  const [isUnlocking, setIsUnlocking] = useState(false)
  const [isShaking, setIsShaking] = useState(false)
  const readyCount = (savedCvs || []).filter((savedCv) => getCvCompleteness(savedCv.cv).complete).length
  const isOpen = readyCount > 0 || isUnlocking
  const tapeText = isOpen
    ? 'ACCÈS AUTORISÉ ● CV COMPLET DISPONIBLE ● ACCÈS AUTORISÉ ● CV COMPLET DISPONIBLE ● ACCÈS AUTORISÉ ● CV COMPLET DISPONIBLE ●'
    : 'ACCÈS RESTREINT ● CV COMPLET EXIGÉ ● ACCÈS RESTREINT ● CV COMPLET EXIGÉ ● ACCÈS RESTREINT ● CV COMPLET EXIGÉ ●'

  const shake = () => {
    setIsShaking(true)
    window.setTimeout(() => setIsShaking(false), 600)
  }

  const handleSelect = (savedCv) => {
    setIsUnlocking(true)
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.setTimeout(async () => {
      const ok = await onSelect(savedCv)
      if (!ok) setIsUnlocking(false)
    }, reduceMotion ? 0 : 900)
  }

  return (
    <main className="cv-lock-page" aria-labelledby="cv-lock-title">
      <div className={`cv-lock-tape${isOpen ? ' is-open' : ''}`} aria-hidden="true">
        <div className="cv-lock-tape-track">
          <span>{tapeText}</span>
          <span>{tapeText}</span>
        </div>
      </div>

      <section className="cv-lock-hero">
        <div className={`cv-lock-padlock${isOpen ? ' is-open' : ''}${isUnlocking ? ' is-unlocking' : ''}${isShaking ? ' is-shaking' : ''}`} aria-hidden="true">
          <svg viewBox="0 0 200 240" className="cv-lock-svg">
            <path className="cv-lock-shackle" d="M52 112V76a48 48 0 0 1 96 0v36" fill="none" stroke="#0B1320" strokeWidth="22" strokeLinecap="round" />
            <path className="cv-lock-shackle-shine" d="M52 112V76a48 48 0 0 1 96 0v36" fill="none" stroke="#FFE14D" strokeWidth="8" strokeLinecap="round" />
            <rect className="cv-lock-body" x="18" y="104" width="164" height="128" rx="22" fill="#0B1320" />
            <rect className="cv-lock-stitch" x="30" y="116" width="140" height="104" rx="14" fill="none" stroke="#FFE14D" strokeWidth="3" strokeDasharray="8 7" />
            <circle className="cv-lock-keyhole" cx="100" cy="158" r="17" fill="#FFE14D" />
            <path className="cv-lock-keyhole" d="M93 168h14l-4 30h-6z" fill="#FFE14D" />
          </svg>
          <span className="cv-lock-stamp">{isOpen ? 'DÉBLOQUÉ' : 'VERROUILLÉ'}</span>
        </div>

        <div className="cv-lock-copy">
          {isOpen ? (
            <>
              <p className="mission-typed">Espace candidatures · accès autorisé</p>
              <h1 id="cv-lock-title" className="mission-display">Choisis le CV <mark className="is-open">qui postule.</mark></h1>
              <p className="cv-lock-lead">
                Sélectionne dans Mes CV le CV joint à tes candidatures. Tu pourras en changer à tout moment.
              </p>
            </>
          ) : (
            <>
              <p className="mission-typed">Espace candidatures · accès restreint</p>
              <h1 id="cv-lock-title" className="mission-display">Choisis d’abord <mark>un CV complet.</mark></h1>
              <p className="cv-lock-lead">
                Les offres et le suivi de tes candidatures s’appuient sur un CV de Mes CV. Enregistre un CV complet pour ouvrir cet espace.
              </p>
            </>
          )}
        </div>
      </section>

      <section className="cv-lock-picker" aria-labelledby="cv-lock-picker-title">
        <div className="cv-lock-picker-head">
          <h2 id="cv-lock-picker-title">Mes CV</h2>
          <span>
            {savedCvs === null ? 'Chargement…' : readyCount ? `${readyCount} CV prêt${readyCount > 1 ? 's' : ''}` : 'Aucun CV complet pour l’instant'}
          </span>
        </div>

        {error && <p className="cv-lock-hint" role="alert">{error}</p>}

        {savedCvs === null ? (
          <p className="cv-lock-lead" role="status"><Loader2 size={16} className="spin-animate" /> Chargement de vos CV…</p>
        ) : savedCvs.length === 0 ? (
          <article className="cv-lock-card">
            <div className="cv-lock-card-top">
              <span className="cv-lock-card-icon" aria-hidden="true"><Files size={22} /></span>
              <div className="cv-lock-card-id">
                <h3>Aucun CV dans Mes CV</h3>
                <p>Remplis ton CV dans l’éditeur, puis clique sur « Enregistrer ».</p>
              </div>
            </div>
            <div className="cv-lock-actions">
              <Link to="/editeur" className="cv-lock-select"><PencilLine size={16} aria-hidden="true" /> Ouvrir l’éditeur</Link>
            </div>
          </article>
        ) : (
          savedCvs.map((savedCv) => (
            <CvChoice key={savedCv.id} savedCv={savedCv} disabled={isUnlocking} onSelect={handleSelect} onShake={shake} />
          ))
        )}
      </section>
    </main>
  )
}
