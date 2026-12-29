import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@clerk/react'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import { draftHasContent, openSavedCvInDraft } from '../../controllers/savedCvController'
import AppDialog from './AppDialog'

/**
 * Ouvre un CV de Mes CV dans l'éditeur, sans perdre celui qui s'y trouve déjà : dans ce cas, la fenêtre `dialog` demande d'abord.
 * run(id, action) : attente et erreur, à afficher par l'écran appelant.
 */
export default function useEditSavedCv(run) {
  const navigate = useNavigate()
  const { userId } = useAuth()
  const flush = useSyncStatus((state) => state.flush)
  const [pending, setPending] = useState(null)

  const open = (savedCv, { saveDraftFirst = false } = {}) => {
    setPending(null)
    return run(savedCv.id, async () => {
      await flush()
      await openSavedCvInDraft(savedCv, { userId, saveDraftFirst })
      await flush()
      navigate('/editeur')
    })
  }

  const edit = (savedCv) => {
    const state = useCVStore.getState()
    if (state.editingSavedCvId === savedCv.id) { navigate('/editeur'); return }
    if (draftHasContent(state)) { setPending(savedCv); return }
    open(savedCv)
  }

  const dialog = pending && (
    <AppDialog
      title="L’éditeur contient un CV non enregistré"
      description={`Pour ouvrir « ${pending.title} », le CV en cours dans l’éditeur va être remplacé.`}
      onClose={() => setPending(null)}
      footer={(
        <>
          <button type="button" className="app-btn app-btn--ghost" onClick={() => setPending(null)}>Annuler</button>
          <button type="button" className="app-btn app-btn--ghost" onClick={() => open(pending)}>Remplacer</button>
          <button type="button" className="app-btn app-btn--primary" data-autofocus onClick={() => open(pending, { saveDraftFirst: true })}>
            Enregistrer d’abord
          </button>
        </>
      )}
    >
      <p className="app-dialog-text">« Enregistrer d’abord » range le CV en cours dans Mes CV avant d’ouvrir celui-ci.</p>
    </AppDialog>
  )

  return { edit, dialog }
}
