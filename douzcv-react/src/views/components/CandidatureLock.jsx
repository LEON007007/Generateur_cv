import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, Loader2, PencilLine } from 'lucide-react'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import CvProgress from './CvProgress'
import CvThumbnail from './CvThumbnail'
import useEditSavedCv from './useEditSavedCv'

/** Un CV de « Mes CV » : sa feuille, son nom, puis « Utiliser ce CV » ou ce qu'il reste à remplir. */
function CvChoice({ savedCv, disabled, isBusy, onSelect, onEdit }) {
  const { complete } = getCvCompleteness(savedCv.cv)
  const { firstName, lastName, title } = savedCv.cv.personalInfo || {}

  return (
    <article className="cv-lock-card">
      <div className="cv-lock-sheet"><CvThumbnail cv={savedCv.cv} /></div>
      <div className="cv-lock-text">
        <h2 translate="no">{savedCv.title}</h2>
        <p translate="no">{[`${firstName || ''} ${lastName || ''}`.trim(), title].filter(Boolean).join(', ')}</p>
        {complete ? (
          <span className="cv-lock-ready"><Check size={14} strokeWidth={3} aria-hidden="true" /> CV complet</span>
        ) : <CvProgress cv={savedCv.cv} />}
      </div>
      <button type="button" className="app-btn app-btn--yellow" onClick={() => (complete ? onSelect : onEdit)(savedCv)} disabled={disabled}>
        {isBusy ? <><Loader2 size={17} className="spin-animate" aria-hidden="true" /> Un instant…</> : complete ? 'Utiliser ce CV' : <><PencilLine size={16} aria-hidden="true" /> Compléter ce CV</>}
      </button>
    </article>
  )
}

/** Cadenas en relief : l'anse est levée quand un CV est complet, enfoncée sinon. */
function Padlock({ isOpen }) {
  return (
    <svg className="cv-lock-icon" viewBox="0 0 160 176" role="img" aria-label={isOpen ? 'Cadenas ouvert' : 'Cadenas fermé'}>
      <defs>
        <linearGradient id="cadenas-corps" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFEE8F" /><stop offset=".45" stopColor="#FFE14D" /><stop offset="1" stopColor="#F5C61C" /></linearGradient>
        <linearGradient id="cadenas-anse" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#4A586B" /><stop offset=".5" stopColor="#1B2738" /><stop offset="1" stopColor="#0B1320" /></linearGradient>
        <radialGradient id="cadenas-ombre"><stop offset="0" stopColor="#0B1320" stopOpacity=".28" /><stop offset="1" stopColor="#0B1320" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="80" cy="164" rx="66" ry="10" fill="url(#cadenas-ombre)" />
      <g fill="none" strokeLinecap="round" transform={isOpen ? 'translate(0 -4) rotate(24 112 76)' : undefined}>
        <path d="M48 84V54a32 32 0 0 1 64 0v30" stroke="url(#cadenas-anse)" strokeWidth="15" />
        <path d="M44 70V54a36 36 0 0 1 22-33" stroke="#fff" strokeOpacity=".38" strokeWidth="3" />
      </g>
      <rect x="18" y="74" width="124" height="88" rx="24" fill="#C99A06" />
      <rect x="18" y="68" width="124" height="88" rx="24" fill="url(#cadenas-corps)" />
      <path d="M40 74h80" stroke="#fff" strokeOpacity=".75" strokeWidth="4" strokeLinecap="round" />
      <circle cx="80" cy="106" r="10" fill="#0B1320" />
      <path d="M80 108v18" stroke="#0B1320" strokeWidth="9" strokeLinecap="round" />
    </svg>
  )
}

/**
 * Écran d'entrée de l'espace Candidatures, tant qu'aucun CV de Mes CV n'est choisi.
 * savedCvs : liste de Mes CV (null pendant le chargement). onBack : un CV est déjà choisi, on peut revenir sans en changer.
 */
export default function CandidatureLock({ savedCvs, error, onSelect, onBack }) {
  const [busyId, setBusyId] = useState(null)
  const isReady = (savedCvs || []).some((savedCv) => getCvCompleteness(savedCv.cv).complete)
  const isLocked = savedCvs && !isReady
  const [editError, setEditError] = useState('')
  const { edit, dialog } = useEditSavedCv(async (id, action) => {
    setBusyId(id)
    setEditError('')
    try {
      await action()
    } catch (failure) {
      setEditError(failure.message)
      setBusyId(null)
    }
  })

  const handleSelect = async (savedCv) => {
    setBusyId(savedCv.id)
    if (!await onSelect(savedCv)) setBusyId(null)
  }

  return (
    <main className="cv-lock-page" aria-labelledby="cv-lock-title">
      <header className="cv-lock-hero">
        {onBack && <button type="button" className="cover-letter-back relief" onClick={onBack} disabled={busyId !== null}><ArrowLeft size={16} aria-hidden="true" /> Retour</button>}
        <div className="cv-lock-stage">{savedCvs && <Padlock isOpen={isReady} />}</div>
        <h1 id="cv-lock-title" className="mission-display">{isLocked ? <>Il vous faut d’abord <mark>un CV complet</mark></> : <>Choisissez le CV <mark>qui postule</mark></>}</h1>
        <p>{isLocked ? 'Terminez un de vos CV à 100 % : le cadenas s’ouvre, et vous pouvez postuler.' : 'Il sera joint à vos candidatures. Vous pourrez en changer quand vous voulez.'}</p>
      </header>

      <section className="cv-lock-picker" aria-label="Mes CV">
        {(error || editError) && <p className="cv-lock-error" role="alert">{error || editError}</p>}
        {savedCvs === null ? (
          <p className="cv-lock-empty" role="status"><Loader2 size={18} className="spin-animate" aria-hidden="true" /> Chargement de vos CV…</p>
        ) : savedCvs.length === 0 ? (
          <div className="cv-lock-empty">
            <p>Vous n’avez pas encore de CV enregistré. Remplissez-le dans l’éditeur, puis touchez « Enregistrer ».</p>
            <Link to="/editeur" className="app-btn app-btn--yellow"><PencilLine size={16} aria-hidden="true" /> Ouvrir l’éditeur</Link>
          </div>
        ) : (
          savedCvs.map((savedCv) => (
            <CvChoice key={savedCv.id} savedCv={savedCv} disabled={busyId !== null} isBusy={busyId === savedCv.id} onSelect={handleSelect} onEdit={edit} />
          ))
        )}
      </section>
      {dialog}
    </main>
  )
}
