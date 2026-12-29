import React, { useState } from 'react'
import { useAuth } from '@clerk/react'
import { Loader2, Save } from 'lucide-react'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import { hasLetterText, letterSender, saveProposal, suggestLetterTitle } from '../../models/savedLetters'
import { saveLetter } from '../../controllers/savedLetterController'
import AppDialog from './AppDialog'

/** Range la lettre de la page Lettre dans Mes lettres. Elle reste à l'écran. onSaved(nom). */
export default function SaveLetterDialog({ onSaved, onWrite, onClose }) {
  const { userId } = useAuth()
  const flush = useSyncStatus((state) => state.flush)
  const coverLetter = useCVStore((state) => state.coverLetter)
  const [proposal] = useState(() => saveProposal(coverLetter))
  const [title, setTitle] = useState(proposal.title)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const save = async (id) => {
    setBusy(id || 'new')
    setError('')
    try {
      await flush() // la signature doit être en ligne avant d'être copiée
      const state = useCVStore.getState()
      const name = !id && proposal.id && title === proposal.title ? `${suggestLetterTitle(state.coverLetter)} (copie)` : title
      const savedAs = await saveLetter({ id, title: name, coverLetter: state.coverLetter, sender: letterSender(state.personalInfo, state.coverLetter), userId })
      useCVStore.getState().mergeCoverLetter({ savedAs })
      onSaved(savedAs.title)
    } catch (saveError) {
      setError(saveError.message)
      setBusy('')
    }
  }

  if (!hasLetterText(coverLetter)) {
    return (
      <AppDialog
        title="Votre lettre est encore vide"
        description="Écrivez-la, ou laissez l’IA la rédiger, puis revenez l’enregistrer."
        onClose={onClose}
        footer={<button type="button" className="app-btn app-btn--yellow" data-autofocus onClick={onWrite}>Écrire ma lettre</button>}
      />
    )
  }
  return (
    <AppDialog
      title="Enregistrer dans Mes lettres"
      description={proposal.otherCompany
        ? `L’entreprise a changé : votre lettre pour « ${proposal.otherCompany} » est gardée, celle-ci est rangée à part.`
        : proposal.id ? 'Cette lettre est déjà dans Mes lettres.' : 'Vous pourrez la reprendre, la copier pour une autre entreprise ou la joindre à un e-mail.'}
      onClose={onClose}
      busy={Boolean(busy)}
      footer={(
        <>
          {proposal.id && (
            <button type="button" className="app-btn app-btn--ghost" onClick={() => save(null)} disabled={Boolean(busy)}>
              {busy === 'new' && <Loader2 size={16} className="spin-animate" aria-hidden="true" />} Garder les deux
            </button>
          )}
          <button type="submit" form="save-letter-form" className="app-btn app-btn--yellow" disabled={Boolean(busy)}>
            {busy && (busy !== 'new' || !proposal.id) ? <Loader2 size={16} className="spin-animate" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
            {proposal.id ? 'Mettre à jour' : 'Enregistrer'}
          </button>
        </>
      )}
    >
      <form id="save-letter-form" onSubmit={(event) => { event.preventDefault(); save(proposal.id) }}>
        <label className="app-field">
          <span>Nom de la lettre</span>
          <input data-autofocus value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} placeholder="Ex. Lettre – Orange Cameroun" />
        </label>
        {error && <p role="alert" className="app-field-error">{error}</p>}
      </form>
    </AppDialog>
  )
}
