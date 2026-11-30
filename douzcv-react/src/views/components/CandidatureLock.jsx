import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, X, PencilLine, FileText, ArrowRight } from 'lucide-react'

// Écran verrouillé de l'espace Candidatures : l'utilisateur doit choisir un CV complété.
export default function CandidatureLock({ cv, completeness, onSelect }) {
  const [isUnlocking, setIsUnlocking] = useState(false)
  const [isShaking, setIsShaking] = useState(false)
  const displayName = cv.name || 'CV sans nom'
  // Cadenas ouvert (vert) dès que toutes les conditions du CV sont remplies.
  const isOpen = completeness.complete || isUnlocking
  const tapeText = isOpen
    ? 'ACCÈS AUTORISÉ ● CV COMPLET VALIDÉ ● ACCÈS AUTORISÉ ● CV COMPLET VALIDÉ ● ACCÈS AUTORISÉ ● CV COMPLET VALIDÉ ●'
    : 'ACCÈS RESTREINT ● CV COMPLET EXIGÉ ● ACCÈS RESTREINT ● CV COMPLET EXIGÉ ● ACCÈS RESTREINT ● CV COMPLET EXIGÉ ●'

  const handleSelect = () => {
    if (!completeness.complete) {
      setIsShaking(true)
      window.setTimeout(() => setIsShaking(false), 600)
      return
    }
    setIsUnlocking(true)
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.setTimeout(onSelect, reduceMotion ? 0 : 900)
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
              <h1 id="cv-lock-title" className="mission-display">Ton CV est <mark className="is-open">complet.</mark></h1>
              <p className="cv-lock-lead">
                Toutes les conditions sont remplies. Sélectionne ton CV pour entrer dans l’espace candidatures.
              </p>
            </>
          ) : (
            <>
              <p className="mission-typed">Espace candidatures · accès restreint</p>
              <h1 id="cv-lock-title" className="mission-display">Choisis d’abord <mark>un CV complet.</mark></h1>
              <p className="cv-lock-lead">
                Les offres, l’analyse CV · offre et le suivi Kanban s’appuient sur ton CV. Sélectionne un CV complété pour ouvrir cet espace.
              </p>
            </>
          )}
        </div>
      </section>

      <section className="cv-lock-picker" aria-labelledby="cv-lock-picker-title">
        <div className="cv-lock-picker-head">
          <h2 id="cv-lock-picker-title">Mes CV</h2>
          <span>{completeness.complete ? '1 CV prêt' : 'Aucun CV complet pour l’instant'}</span>
        </div>

        <article className={`cv-lock-card${completeness.complete ? ' is-ready' : ''}`}>
          <span className="cv-lock-pin" aria-hidden="true" />
          <div className="cv-lock-card-top">
            <span className="cv-lock-card-icon" aria-hidden="true"><FileText size={22} /></span>
            <div className="cv-lock-card-id">
              <h3>{displayName}</h3>
              <p>{cv.title || 'Titre professionnel à préciser'} · modèle {cv.template}</p>
            </div>
            <span className={`cv-lock-status${completeness.complete ? ' is-ready' : ''}`}>
              {completeness.complete ? 'COMPLET' : `${completeness.percent} %`}
            </span>
          </div>

          <div className="cv-lock-progress" role="progressbar" aria-label="Progression du CV" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completeness.percent}>
            <span style={{ width: `${completeness.percent}%` }} />
          </div>

          <ul className="cv-lock-checks">
            {completeness.checks.map((check) => (
              <li key={check.id} className={check.ok ? 'is-ok' : 'is-missing'}>
                {check.ok ? <Check size={15} aria-hidden="true" /> : <X size={15} aria-hidden="true" />}
                <span>{check.label}</span>
                <span className="sr-only">{check.ok ? ' : complété' : ' : manquant'}</span>
              </li>
            ))}
          </ul>

          <div className="cv-lock-actions">
            <button
              type="button"
              className="cv-lock-select"
              onClick={handleSelect}
              aria-disabled={!completeness.complete}
              disabled={isUnlocking}
            >
              {completeness.complete ? 'Sélectionner ce CV' : 'CV incomplet'} <ArrowRight size={17} aria-hidden="true" />
            </button>
            <Link to="/editeur" className="cv-lock-edit"><PencilLine size={16} aria-hidden="true" />{completeness.complete ? 'Modifier le CV' : 'Compléter ce CV'}</Link>
          </div>
          {!completeness.complete && (
            <p className="cv-lock-hint" role="status">
              Il manque {completeness.total - completeness.done} élément{completeness.total - completeness.done > 1 ? 's' : ''} avant de pouvoir sélectionner ce CV.
            </p>
          )}
        </article>
      </section>
    </main>
  )
}
