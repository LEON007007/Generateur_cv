import React, { useState } from 'react'
import { ChevronRight, FileText, Files, Loader2 } from 'lucide-react'
import { listSavedLetters } from '../../controllers/savedLetterController'

/** « Utiliser une de mes lettres » : la liste s'ouvre dans la fenêtre d'e-mail. onPick(lettre) peut échouer avec un message lisible. */
export default function LetterPicker({ onPick, disabled }) {
  const [letters, setLetters] = useState(null) // null = fermé
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  const run = async (id, action) => {
    setBusyId(id)
    setError('')
    try {
      setLetters(await action())
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="letter-picker">
      <button
        type="button"
        className="app-btn app-btn--sm relief"
        aria-expanded={Boolean(letters)}
        disabled={disabled || Boolean(busyId)}
        onClick={() => (letters ? setLetters(null) : run('liste', listSavedLetters))}
      >
        {busyId === 'liste' ? <Loader2 size={15} className="spin-animate" aria-hidden="true" /> : <Files size={15} aria-hidden="true" />} Utiliser une de mes lettres
      </button>
      {letters?.length === 0 && <p className="app-dialog-text">Aucune lettre enregistrée. Dans « Lettre », écrivez-en une puis touchez « Enregistrer ».</p>}
      {letters?.length > 0 && (
        <ul className="pick-list">
          {letters.map((letter) => (
            <li key={letter.id}>
              <button
                type="button"
                className="pick-row"
                disabled={Boolean(busyId)}
                onClick={() => run(letter.id, async () => { await onPick(letter); return null })}
              >
                <FileText size={20} aria-hidden="true" />
                <span className="pick-text">
                  <strong>{letter.title}</strong>
                  <span>{letter.coverLetter.jobTitle || 'Sans poste précis'}</span>
                </span>
                {busyId === letter.id ? <Loader2 size={18} className="spin-animate" aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="app-field-error" role="alert">{error}</p>}
    </div>
  )
}
