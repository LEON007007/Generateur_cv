import React, { useState } from 'react'
import { useClerk, useUser } from '@clerk/react'
import { CheckCircle2, ExternalLink, KeyRound, Loader2, LogOut, Mail, ShieldAlert, Trash2, UserRound } from 'lucide-react'
import { useSyncStatus } from '../../models/syncStatusStore'
import { deleteAllMyData } from '../../controllers/accountDataController'
import { connectGmail, getGmailStatus, GOOGLE_PERMISSIONS_URL } from '../../controllers/gmailController'
import AppDialog from '../components/AppDialog'
import '../styles/settings.css'

const MIN_PASSWORD = 8

// Messages Clerk les plus courants, en français.
function passwordErrorMessage(error) {
  const code = error?.errors?.[0]?.code
  switch (code) {
    case 'form_password_incorrect': return 'Le mot de passe actuel est incorrect.'
    case 'form_password_pwned': return 'Ce mot de passe a fuité lors d’une fuite de données connue. Choisissez-en un autre.'
    case 'form_password_length_too_short': return `Le mot de passe doit contenir au moins ${MIN_PASSWORD} caractères.`
    case 'form_password_validation_failed': return 'Le mot de passe actuel est incorrect.'
    case 'form_password_not_strong_enough': return 'Ce mot de passe est trop faible. Mélangez lettres, chiffres et symboles.'
    default: return error?.errors?.[0]?.longMessage || error?.message || 'Le mot de passe n’a pas pu être modifié.'
  }
}

function PasswordSection({ user }) {
  const hasPassword = user.passwordEnabled
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const [state, setState] = useState({ busy: false, error: '', done: '' })

  const submit = async (event) => {
    event.preventDefault()
    if (form.next.length < MIN_PASSWORD) {
      setState({ busy: false, error: `Le nouveau mot de passe doit contenir au moins ${MIN_PASSWORD} caractères.`, done: '' })
      return
    }
    if (form.next !== form.confirm) {
      setState({ busy: false, error: 'Les deux nouveaux mots de passe ne sont pas identiques.', done: '' })
      return
    }
    setState({ busy: true, error: '', done: '' })
    try {
      await user.updatePassword(hasPassword
        ? { currentPassword: form.current, newPassword: form.next, signOutOfOtherSessions: true }
        : { newPassword: form.next, signOutOfOtherSessions: true })
      setForm({ current: '', next: '', confirm: '' })
      setState({ busy: false, error: '', done: hasPassword ? 'Mot de passe modifié. Vos autres appareils ont été déconnectés.' : 'Mot de passe défini. Vous pouvez aussi vous connecter avec votre e-mail.' })
    } catch (error) {
      setState({ busy: false, error: passwordErrorMessage(error), done: '' })
    }
  }

  return (
    <section className="settings-card" aria-labelledby="settings-password">
      <h2 id="settings-password"><KeyRound size={18} aria-hidden="true" /> Mot de passe</h2>
      <p className="settings-help">
        {hasPassword
          ? 'Choisissez un nouveau mot de passe d’au moins 8 caractères.'
          : 'Votre compte utilise la connexion Google. Vous pouvez aussi définir un mot de passe pour vous connecter avec votre e-mail.'}
      </p>
      <form className="settings-form" onSubmit={submit}>
        {hasPassword && (
          <label className="app-field">
            <span>Mot de passe actuel</span>
            <input type="password" autoComplete="current-password" required value={form.current} onChange={(event) => setForm({ ...form, current: event.target.value })} />
          </label>
        )}
        <label className="app-field">
          <span>Nouveau mot de passe</span>
          <input type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={form.next} onChange={(event) => setForm({ ...form, next: event.target.value })} />
        </label>
        <label className="app-field">
          <span>Confirmer le nouveau mot de passe</span>
          <input type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={form.confirm} onChange={(event) => setForm({ ...form, confirm: event.target.value })} />
        </label>
        {state.error && <p className="app-field-error" role="alert">{state.error}</p>}
        {state.done && <p className="settings-success" role="status"><CheckCircle2 size={16} aria-hidden="true" /> {state.done}</p>}
        <div>
          <button type="submit" className="app-btn app-btn--primary" disabled={state.busy}>
            {state.busy && <Loader2 size={16} className="spin-animate" />}
            {hasPassword ? 'Changer le mot de passe' : 'Définir un mot de passe'}
          </button>
        </div>
      </form>
    </section>
  )
}

function GmailSection({ user }) {
  const status = getGmailStatus(user)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const connect = async () => {
    setBusy(true)
    setError('')
    try {
      await connectGmail(user, '/parametres')
    } catch (connectError) {
      setError(connectError?.errors?.[0]?.longMessage || connectError.message)
      setBusy(false)
    }
  }

  return (
    <section className="settings-card" aria-labelledby="settings-gmail">
      <h2 id="settings-gmail"><Mail size={18} aria-hidden="true" /> Envoi d’e-mails (Gmail)</h2>
      {status.connected ? (
        <>
          <p className="settings-success"><CheckCircle2 size={16} aria-hidden="true" /> Connecté : vos candidatures partent de <strong>{status.email}</strong>.</p>
          <p className="settings-help">
            Pour retirer l’autorisation, rendez-vous dans les connexions de votre compte Google et supprimez douzCv.
          </p>
          <a className="app-btn app-btn--ghost" href={GOOGLE_PERMISSIONS_URL} target="_blank" rel="noreferrer">
            Gérer dans mon compte Google <ExternalLink size={15} aria-hidden="true" />
          </a>
        </>
      ) : (
        <>
          <p className="settings-help">
            Connectez votre Gmail pour envoyer vos candidatures directement depuis douzCv : elles partent de votre adresse et apparaissent dans vos « Envoyés ».
          </p>
          {error && <p className="app-field-error" role="alert">{error}</p>}
          <button type="button" className="app-btn app-btn--yellow" onClick={connect} disabled={busy}>
            {busy ? <Loader2 size={16} className="spin-animate" /> : <Mail size={16} aria-hidden="true" />}
            Connecter Gmail
          </button>
        </>
      )}
    </section>
  )
}

export default function Settings() {
  const { user } = useUser()
  const { signOut } = useClerk()
  const { flush, retry } = useSyncStatus()
  const [confirmErase, setConfirmErase] = useState(false)
  const [erase, setErase] = useState({ busy: false, message: '' })

  if (!user) return null

  const handleErase = async () => {
    setErase({ busy: true, message: '' })
    try {
      await flush()
      await deleteAllMyData(user.id)
      retry() // recharge le compte : un CV vide est recréé
      setConfirmErase(false)
      setErase({ busy: false, message: 'Toutes vos données ont été effacées.' })
    } catch (error) {
      setErase({ busy: false, message: error.message })
    }
  }

  return (
    <main className="settings-page" aria-labelledby="settings-title">
      <header className="settings-header">
        <p className="mycv-eyebrow"><UserRound size={15} aria-hidden="true" /> Mon compte</p>
        <h1 id="settings-title" className="mission-display">Paramètres</h1>
      </header>

      <section className="settings-card settings-account" aria-label="Mon compte">
        <img src={user.imageUrl} alt="" className="settings-avatar" />
        <div>
          <p className="settings-name">{user.fullName || 'Mon compte'}</p>
          <p className="settings-help">{user.primaryEmailAddress?.emailAddress}</p>
        </div>
        <button type="button" className="app-btn app-btn--ghost settings-signout" onClick={() => signOut({ redirectUrl: '/connexion' })}>
          <LogOut size={16} aria-hidden="true" /> Se déconnecter
        </button>
      </section>

      <PasswordSection user={user} />
      <GmailSection user={user} />

      <section className="settings-card settings-danger" aria-labelledby="settings-danger">
        <h2 id="settings-danger"><ShieldAlert size={18} aria-hidden="true" /> Zone sensible</h2>
        <p className="settings-help">Supprime définitivement vos CV, lettres, candidatures, e-mails envoyés et images. Votre compte reste actif.</p>
        {erase.message && <p className="settings-help" role="status">{erase.message}</p>}
        <div>
          <button type="button" className="app-btn app-btn--danger" onClick={() => setConfirmErase(true)}>
            <Trash2 size={16} aria-hidden="true" /> Effacer toutes mes données
          </button>
        </div>
      </section>

      {confirmErase && (
        <AppDialog
          title="Effacer toutes vos données ?"
          description="Vos CV (Mes CV compris), lettres, candidatures, historique d’e-mails et images seront supprimés. Cette action est irréversible."
          onClose={() => setConfirmErase(false)}
          busy={erase.busy}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setConfirmErase(false)} disabled={erase.busy}>Annuler</button>
              <button type="button" className="app-btn app-btn--danger" onClick={handleErase} disabled={erase.busy}>
                {erase.busy ? <Loader2 size={16} className="spin-animate" /> : <Trash2 size={16} />} Tout effacer
              </button>
            </>
          )}
        />
      )}
    </main>
  )
}
