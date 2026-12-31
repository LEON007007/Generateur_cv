import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@clerk/react'
import { Check, Loader2, Save } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import { refreshAutomation } from '../../controllers/autoCvController'
import { getCvCompleteness } from '../../controllers/cvCompletenessController'
import { saveDraftAsCv, suggestCvTitle, validateCvForSaving } from '../../controllers/savedCvController'
import AppDialog from './AppDialog'

/**
 * « Enregistrer dans Mes CV » (éditeur).
 * - Nouveau CV : demande son nom ; CV repris depuis Mes CV : mise à jour directe.
 * - Après la confirmation du serveur seulement, l'éditeur et la lettre sont vidés.
 */
export default function SaveToMyCvsButton({ className = '' }) {
  const { userId } = useAuth()
  const editingSavedCvId = useCVStore((state) => state.editingSavedCvId)
  const flush = useSyncStatus((state) => state.flush)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(null) // { title, updated, percent }

  useEffect(() => {
    if (!saved) return undefined
    const timer = window.setTimeout(() => setSaved(null), 7000)
    return () => window.clearTimeout(timer)
  }, [saved])

  const save = async (cvTitle) => {
    setIsSaving(true)
    setError('')
    try {
      // Les dernières modifications (et la photo) doivent être enregistrées avant la copie.
      await flush()
      const state = useCVStore.getState()
      const result = await saveDraftAsCv({ state, userId, title: cvTitle })
      refreshAutomation(userId).catch((error) => console.warn('[matin]', error.message))
      // Vidage seulement après la réponse du serveur : rien n'est perdu en cas d'erreur.
      useCVStore.getState().clearDraftContent()
      setIsDialogOpen(false)
      setSaved({ title: result.title, updated: Boolean(state.editingSavedCvId), percent: getCvCompleteness(result.content).percent })
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleClick = () => {
    setError('')
    const { personalInfo } = useCVStore.getState()
    try {
      validateCvForSaving(personalInfo)
    } catch (validationError) {
      setError(validationError.message)
      return
    }
    if (editingSavedCvId) {
      save()
    } else {
      setTitle(suggestCvTitle(personalInfo))
      setIsDialogOpen(true)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={isSaving}
        className={`btn-subheader-action btn-save-cv relief relief--yellow${className ? ` ${className}` : ''}`}
        title={editingSavedCvId ? 'Mettre à jour ce CV dans Mes CV' : 'Enregistrer ce CV dans Mes CV'}
      >
        {isSaving ? <Loader2 size={15} className="spin-animate" /> : <Save size={15} />}
        <span>{editingSavedCvId ? 'Mettre à jour' : 'Enregistrer'}</span>
      </button>

      {error && !isDialogOpen && (
        <p role="alert" className="save-cv-inline-error">{error}</p>
      )}

      {isDialogOpen && (
        <AppDialog
          title="Enregistrer dans Mes CV"
          description="Votre CV sera rangé dans Mes CV, puis l’éditeur repartira d’une page vierge."
          onClose={() => setIsDialogOpen(false)}
          busy={isSaving}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" onClick={() => setIsDialogOpen(false)} disabled={isSaving}>Annuler</button>
              <button type="submit" form="save-cv-form" className="app-btn app-btn--primary" disabled={isSaving}>
                {isSaving ? <Loader2 size={16} className="spin-animate" /> : <Save size={16} />}
                Enregistrer
              </button>
            </>
          )}
        >
          <form id="save-cv-form" onSubmit={(event) => { event.preventDefault(); save(title) }}>
            <label className="app-field">
              <span>Nom du CV</span>
              <input
                data-autofocus
                value={title}
                maxLength={80}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Ex. CV – Responsable commercial"
              />
            </label>
            {error && <p role="alert" className="app-field-error">{error}</p>}
          </form>
        </AppDialog>
      )}

      {saved && (
        <div className="app-toast" role="status">
          <Check size={18} aria-hidden="true" />
          <span>
            « {saved.title} » {saved.updated ? 'mis à jour' : 'enregistré'} {saved.percent < 100 ? `dans Mes CV. Il est rempli à ${saved.percent} % : terminez-le pour pouvoir postuler.` : 'dans Mes CV. L’éditeur est prêt pour un nouveau CV.'}
          </span>
          <Link to="/mes-cv" className="app-toast-link">Voir Mes CV</Link>
        </div>
      )}
    </>
  )
}
