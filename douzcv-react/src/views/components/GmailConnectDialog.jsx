import React, { useState } from 'react'
import { useUser } from '@clerk/react'
import { ArrowRight, Loader2, Mail, ShieldCheck } from 'lucide-react'
import { connectGmail } from '../../controllers/gmailController'
import AppDialog from './AppDialog'

/**
 * Explique la connexion Gmail AVANT la redirection vers Google.
 * Tant que Google n'a pas validé douzCv, il affiche un avertissement « application non validée » :
 * on montre à l'utilisateur les clics à faire pour qu'il ne prenne pas peur. `reason` : ce qu'il voulait faire et qui le demande.
 */
export default function GmailConnectDialog({ reason, returnPath, onClose }) {
  const { user } = useUser()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const go = async () => {
    setBusy(true)
    setError('')
    try {
      await connectGmail(user, returnPath)
    } catch (connectError) {
      setError(connectError.message)
      setBusy(false)
    }
  }

  return (
    <AppDialog
      title="Connecter votre Gmail"
      description={reason}
      onClose={onClose}
      busy={busy}
      footer={(
        <>
          <button type="button" className="app-btn app-btn--ghost" onClick={onClose} disabled={busy}>Annuler</button>
          <button type="button" className="app-btn app-btn--primary" data-autofocus onClick={go} disabled={busy}>
            {busy ? <Loader2 size={16} className="spin-animate" /> : <ArrowRight size={16} />} Continuer vers Google
          </button>
        </>
      )}
    >
      <div className="gmail-connect">
        <p className="app-dialog-text">
          Vos candidatures partiront de <strong>votre adresse Gmail</strong> et apparaîtront dans vos « Envoyés ».
          douzCv peut seulement <strong>envoyer</strong> les e-mails que vous validez : il ne lit jamais votre boîte.
        </p>

        <div className="gmail-connect-warning">
          <p className="gmail-connect-warning-title">
            <ShieldCheck size={17} aria-hidden="true" /> Google va afficher un avertissement
          </p>
          <p>
            « Google n’a pas validé cette application » : c’est normal, la validation de douzCv par Google est en cours.
            Pour continuer :
          </p>
          <ol className="gmail-connect-steps">
            <li>Cliquez sur <strong>Paramètres avancés</strong> (en bas à gauche).</li>
            {/* Google affiche le domaine technique de la connexion (Clerk) : accounts.dev en développement */}
            <li>Cliquez sur le lien <strong>« Accéder à accounts.dev (non sécurisé) »</strong> en bas : c’est bien douzCv.</li>
            <li>Cochez <strong>« Envoyer des e-mails en votre nom »</strong>, puis <strong>Continuer</strong>.</li>
          </ol>
        </div>

        <p className="gmail-connect-note">
          <Mail size={14} aria-hidden="true" /> Vous pourrez retirer cette autorisation à tout moment depuis votre compte Google.
        </p>
        {error && <p className="app-field-error" role="alert">{error}</p>}
      </div>
    </AppDialog>
  )
}
