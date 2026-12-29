import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, CheckCircle2, ChevronRight, Files, Loader2, RefreshCw } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import { listSavedCvs } from '../../controllers/savedCvController'
import AppDialog from './AppDialog'
import useEditSavedCv from './useEditSavedCv'

// Les CV terminés d'abord, puis du plus rempli au moins rempli.
const withProgress = (cvs) => cvs
  .map((savedCv) => {
    const { checks, percent, complete } = getCvCompleteness(savedCv.cv)
    return { savedCv, percent, complete, missing: checks.filter((check) => !check.ok).map((check) => check.label) }
  })
  .sort((a, b) => b.percent - a.percent)

/** « Mes CV » (éditeur) : liste des CV enregistrés, avec ce qui est rempli ; un appui remet le CV dans l'éditeur. */
export default function MyCvsButton() {
  const editingSavedCvId = useCVStore((state) => state.editingSavedCvId)
  const [isOpen, setIsOpen] = useState(false)
  const [items, setItems] = useState(null) // null = chargement
  const [error, setError] = useState('')
  const [isOpening, setIsOpening] = useState(false)
  const [opened, setOpened] = useState('')

  useEffect(() => {
    if (!opened) return undefined
    const timer = window.setTimeout(() => setOpened(''), 5000)
    return () => window.clearTimeout(timer)
  }, [opened])

  const load = async () => {
    setItems(null)
    setError('')
    try {
      setItems(withProgress(await listSavedCvs()))
    } catch (loadError) {
      setItems([])
      setError(loadError.message)
    }
  }

  const { edit, dialog } = useEditSavedCv(async (id, action) => {
    setIsOpening(true)
    setError('')
    try {
      await action()
      setOpened(items.find(({ savedCv }) => savedCv.id === id).savedCv.title)
    } catch (openError) {
      setError(openError.message)
    } finally {
      setIsOpening(false)
    }
  })

  const pick = (savedCv) => {
    setIsOpen(false)
    edit(savedCv)
  }

  return (
    <>
      <button
        type="button"
        className="btn-subheader-action relief"
        onClick={() => { setIsOpen(true); load() }}
        disabled={isOpening}
        title="Reprendre un CV enregistré"
      >
        {isOpening ? <Loader2 size={15} className="spin-animate" /> : <Files size={15} />}
        <span>Mes CV</span>
      </button>

      {error && !isOpen && <p role="alert" className="save-cv-inline-error">{error}</p>}

      {isOpen && (
        <AppDialog
          title="Mes CV"
          description="Touchez un CV pour le remettre dans l’éditeur."
          onClose={() => setIsOpen(false)}
          footer={<Link to="/mes-cv" className="app-btn app-btn--ghost">Gérer mes CV</Link>}
        >
          {error ? (
            <p className="mycv-error" role="alert">
              {error}
              <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={load}><RefreshCw size={14} aria-hidden="true" /> Réessayer</button>
            </p>
          ) : items === null ? (
            <p className="app-dialog-text" role="status"><Loader2 size={15} className="spin-animate" aria-hidden="true" /> Chargement de vos CV…</p>
          ) : items.length === 0 ? (
            <p className="app-dialog-text">Aucun CV enregistré pour l’instant. Remplissez celui-ci, puis touchez « Enregistrer » : vous le retrouverez ici.</p>
          ) : (
            <ul className="pick-list">
              {items.map(({ savedCv, missing, percent, complete }) => (
                <li key={savedCv.id}>
                  <button type="button" className="pick-row" onClick={() => pick(savedCv)}>
                    <span className={`pick-ring${complete ? ' is-complete' : ''}`} style={{ '--done': percent }} aria-hidden="true">
                      {complete ? <Check size={20} strokeWidth={3} /> : <b>{percent}%</b>}
                    </span>
                    <span className="pick-text">
                      <strong>{savedCv.title}</strong>
                      {complete
                        ? <span className="is-complete">Terminé, prêt à envoyer</span>
                        : (
                          <span>
                            {`Rempli à ${percent} %.`} Il manque : {missing.slice(0, missing.length > 4 ? 3 : 4).map((label, index) => (
                              // Un texte par point : chacun se traduit seul (public/langue.js).
                              <React.Fragment key={label}>{index > 0 && ', '}{label}</React.Fragment>
                            ))}{missing.length > 4 && ` et ${missing.length - 3} autres`}
                          </span>
                        )}
                    </span>
                    {savedCv.id === editingSavedCvId ? <small>Ouvert</small> : <ChevronRight size={18} aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </AppDialog>
      )}

      {dialog}

      {opened && (
        <div className="app-toast" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{`« ${opened} » est dans l’éditeur.`}</span>
        </div>
      )}
    </>
  )
}
