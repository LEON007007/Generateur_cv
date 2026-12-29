import React from 'react'
import { CheckCircle2, ChevronRight, FileText, FileType, Loader2 } from 'lucide-react'
import AppDialog from './AppDialog'

const FORMATS = [
  { id: 'pdf', name: 'PDF', help: 'Pour envoyer : la mise en page ne bouge pas.', icon: FileText },
  { id: 'docx', name: 'Word', help: 'Pour changer le texte plus tard.', icon: FileType }
]

/** Choix du format, puis téléchargement. `onDownload(format)` échoue avec un message lisible. */
export default function LetterDownloadDialog({ isEmpty, onDownload, onWrite, onClose }) {
  const [busy, setBusy] = React.useState('')
  const [done, setDone] = React.useState('')
  const [error, setError] = React.useState('')

  const download = async (format) => {
    setBusy(format)
    setDone('')
    setError('')
    try {
      await onDownload(format)
      setDone(format)
    } catch (failure) {
      setError(failure.message || 'Le téléchargement a échoué. Réessayez.')
    } finally {
      setBusy('')
    }
  }

  if (isEmpty) {
    return (
      <AppDialog
        title="Votre lettre est encore vide"
        description="Écrivez-la, ou laissez l’IA la rédiger, puis revenez la télécharger."
        onClose={onClose}
        footer={<button type="button" className="app-btn app-btn--yellow" data-autofocus onClick={onWrite}>Écrire ma lettre</button>}
      />
    )
  }
  return (
    <AppDialog title="Exporter la lettre" description="Dans quel format la voulez-vous ?" onClose={onClose} busy={Boolean(busy)}>
      <div className="letter-formats">
        {FORMATS.map(({ id, name, help, icon: Icon }) => (
          <button key={id} type="button" className={`letter-format letter-format--${id}`} onClick={() => download(id)} disabled={Boolean(busy)}>
            <span className="letter-format-icon" aria-hidden="true"><Icon size={22} /></span>
            <span className="letter-format-text"><strong translate="no">{name}</strong><span>{help}</span></span>
            {busy === id
              ? <Loader2 size={20} className="spin-animate" aria-hidden="true" />
              : done === id ? <CheckCircle2 size={20} className="letter-format-done" aria-hidden="true" /> : <ChevronRight size={20} aria-hidden="true" />}
          </button>
        ))}
      </div>
      <p className="letter-formats-status" role="status">{busy ? 'Préparation du fichier…' : done && 'C’est fait : la lettre est dans vos téléchargements.'}</p>
      {error && <p className="app-field-error" role="alert">{error}</p>}
    </AppDialog>
  )
}
