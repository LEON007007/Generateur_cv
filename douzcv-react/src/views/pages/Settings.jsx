import React, { useEffect, useReducer, useState } from 'react'
import { useClerk, useUser } from '@clerk/react'
import { BellRing, Camera, CheckCircle2, Download, ExternalLink, KeyRound, Languages, LifeBuoy, Loader2, LogOut, Mail, MessageCircle, Share, ShieldAlert, Smartphone, Trash2, UserRound } from 'lucide-react'
import { askRemoval } from '../../models/confirmStore'
import { useCVStore } from '../../models/cvStore'
import { useSyncStatus } from '../../models/syncStatusStore'
import { deleteAllMyData } from '../../controllers/accountDataController'
import { avatarToBlob } from '../../controllers/imageStorageController'
import { pushState, pushSupported, stopPush } from '../../controllers/pushController'
import { getGmailStatus, GOOGLE_PERMISSIONS_URL, needsGmail } from '../../controllers/gmailController'
import { checkGmail } from '../../controllers/matinController'
import AppDialog from '../components/AppDialog'
import GmailConnectDialog from '../components/GmailConnectDialog'
import { installApp, installGesture, isIos, useInstallState } from '../../models/install'
import { useLangue } from '../../models/langue'
import '../styles/settings.css'
import '../styles/install.css'

const MIN_PASSWORD = 8

// Assistance douzCv (mêmes coordonnées que la page d'accueil), identiques pour tous les comptes.
const SUPPORT_EMAIL = 'olivieratangana3@gmail.com'
const SUPPORT_WHATSAPP = '237655549149'
const SUPPORT_WHATSAPP_LABEL = '+237 655 549 149'
const SUPPORT_MESSAGE = 'Bonjour, j’ai besoin d’aide sur douzCv.'

// Drapeau du Cameroun : vert, rouge (étoile jaune), jaune.
function CameroonFlag() {
  return (
    <svg className="settings-flag" viewBox="0 0 30 20" width="24" height="16" role="img" aria-label="Cameroun">
      <rect width="10" height="20" x="0" fill="#007A5E" />
      <rect width="10" height="20" x="10" fill="#CE1126" />
      <rect width="10" height="20" x="20" fill="#FCD116" />
      <polygon fill="#FCD116" points="15,6 15.94,8.71 18.8,8.76 16.52,10.49 17.35,13.24 15,11.6 12.65,13.24 13.48,10.49 11.2,8.76 14.06,8.71" />
    </svg>
  )
}

/** Une carte : une pastille de couleur, un titre, puis ce qu'on peut y faire. */
function Card({ id, icon: Icon, tone, title, className = '', children }) {
  return (
    <section className={`settings-card ${className}`} aria-labelledby={id}>
      <h2 id={id}><span className={`icon-chip icon-chip--${tone}`} aria-hidden="true"><Icon size={20} /></span> {title}</h2>
      {children}
    </section>
  )
}

/** Même choix que sur la page d'accueil : le clic est géré par public/langue.js. */
function LanguageSection() {
  const langue = useLangue()
  return (
    <Card id="settings-langue" icon={Languages} tone="blue" title="Langue">
      <p className="settings-help">Change les menus, les boutons et les explications. Vos CV et vos lettres restent dans la langue où vous les avez écrits.</p>
      <div className="settings-langue" data-langue role="group" aria-labelledby="settings-langue" translate="no">
        <button type="button" value="fr" lang="fr" className={`relief${langue === 'fr' ? ' relief--yellow' : ''}`} aria-pressed={langue === 'fr'}>Français</button>
        <button type="button" value="en" lang="en" className={`relief${langue === 'en' ? ' relief--yellow' : ''}`} aria-pressed={langue === 'en'}>English</button>
      </div>
    </Card>
  )
}

/** Toujours là, mais jamais obligatoire. Une fois l'application installée, on le dit et on ne demande plus rien. */
function InstallSection() {
  const state = useInstallState()
  return (
    <Card id="settings-install" icon={Smartphone} tone="blue" title="Installer l’application" className="settings-install">
      {state === 'app' && <p className="settings-success"><CheckCircle2 size={18} aria-hidden="true" /> C’est fait : vous êtes dans l’application.</p>}
      {state === 'done' && (
        <>
          <p className="settings-success"><CheckCircle2 size={18} aria-hidden="true" /> L’application est installée.</p>
          <p className="settings-help">Ouvrez-la depuis votre écran d’accueil ou votre bureau.</p>
        </>
      )}
      {(state === 'ready' || state === 'again') && (
        <>
          <p className="settings-help">{state === 'again' ? 'Vous l’avez déjà sur un autre appareil. Vous pouvez aussi l’installer ici.' : 'douzCv s’ouvre en un geste, comme vos autres applications. C’est gratuit et léger.'}</p>
          <div>
            <button type="button" className="app-btn relief relief--yellow" onClick={() => installApp()}>
              <Download size={17} aria-hidden="true" /> Installer l’application
            </button>
          </div>
        </>
      )}
      {state === 'gesture' && (isIos() ? (
        <>
          <ol className="settings-install-steps">
            <li><span>Touchez <Share size={17} role="img" aria-label="Partager" /> Partager (parfois rangé dans « ••• »).</span></li>
            <li><span>Choisissez « Sur l’écran d’accueil », puis « Ajouter ».</span></li>
            <li><span>Ouvrez douzCv depuis sa nouvelle icône et connectez-vous.</span></li>
          </ol>
          <p className="settings-help">Sur iPhone, la cloche ne marche que dans l’application installée.</p>
        </>
      ) : <p className="settings-help">{installGesture()}</p>)}
      {state === '' && <p className="settings-help">Déjà installée ? Ouvrez-la depuis votre écran d’accueil. Sinon, ouvrez douzCv dans Chrome, touchez le menu ⋮, puis « Installer l’application ».</p>}
    </Card>
  )
}

/** Chaque téléphone ou ordinateur s'ajoute à part : c'est ici qu'on active ou coupe celui-ci. */
function NotificationsSection({ userId }) {
  const [, refresh] = useReducer((count) => count + 1, 0)
  useEffect(() => {
    window.addEventListener('push-change', refresh)
    return () => window.removeEventListener('push-change', refresh)
  }, [])
  if (!pushSupported()) return null
  return (
    <Card id="settings-notifications" icon={BellRing} tone="yellow" title="Cloche et notifications" className="settings-notifications">
      {pushState(userId) === 'on'
        ? <p className="settings-success"><CheckCircle2 size={18} aria-hidden="true" /> Votre cloche est activée sur cet appareil.</p>
        : (
          <>
            <p className="settings-help">Cet appareil ne vous prévient pas encore des réponses et des nouvelles offres.</p>
            <div>
              <button type="button" className="app-btn relief relief--yellow" onClick={() => window.dispatchEvent(new Event('push-ask'))}>
                <BellRing size={17} aria-hidden="true" /> Activer ma cloche
              </button>
            </div>
          </>
        )}
    </Card>
  )
}

function SupportSection() {
  return (
    <Card id="settings-support" icon={LifeBuoy} tone="green" title="Assistance" className="settings-support">
      <p className="settings-help">Une question, un souci avec votre CV ou vos candidatures ? L’équipe douzCv vous répond.</p>
      <div className="settings-support-links">
        <a className="settings-support-link relief" href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Assistance douzCv')}`}>
          <span className="settings-support-icon settings-support-icon--mail" aria-hidden="true"><Mail size={18} /></span>
          <span className="settings-support-text">
            <span className="settings-support-label">E-mail</span>
            <span className="settings-support-value">{SUPPORT_EMAIL}</span>
          </span>
        </a>
        <a className="settings-support-link relief" href={`https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(SUPPORT_MESSAGE)}`} target="_blank" rel="noopener noreferrer">
          <span className="settings-support-icon settings-support-icon--whatsapp" aria-hidden="true"><MessageCircle size={18} /></span>
          <span className="settings-support-text">
            <span className="settings-support-label">WhatsApp</span>
            <span className="settings-support-value"><CameroonFlag /> {SUPPORT_WHATSAPP_LABEL}</span>
          </span>
          <ExternalLink size={15} className="settings-support-external" aria-hidden="true" />
        </a>
      </div>
    </Card>
  )
}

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
  const [isOpen, setIsOpen] = useState(false)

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
      setIsOpen(false)
      setState({ busy: false, error: '', done: hasPassword ? 'Mot de passe modifié. Vos autres appareils ont été déconnectés.' : 'Mot de passe défini. Vous pouvez aussi vous connecter avec votre e-mail.' })
    } catch (error) {
      setState({ busy: false, error: passwordErrorMessage(error), done: '' })
    }
  }

  return (
    <Card id="settings-password" icon={KeyRound} tone="grey" title="Mot de passe" className="settings-password">
      <p className="settings-help">
        {hasPassword
          ? 'Choisissez un nouveau mot de passe d’au moins 8 caractères.'
          : 'Votre compte utilise la connexion Google. Vous pouvez aussi définir un mot de passe pour vous connecter avec votre e-mail.'}
      </p>
      {state.done && <p className="settings-success" role="status"><CheckCircle2 size={18} aria-hidden="true" /> {state.done}</p>}
      {!isOpen && <div><button type="button" className="app-btn relief" onClick={() => setIsOpen(true)}><KeyRound size={16} aria-hidden="true" /> {hasPassword ? 'Changer le mot de passe' : 'Définir un mot de passe'}</button></div>}
      {isOpen && <form className="settings-form" onSubmit={submit}>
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
        <div className="settings-form-actions">
          <button type="submit" className="app-btn relief relief--yellow" disabled={state.busy}>
            {state.busy && <Loader2 size={16} className="spin-animate" />} Enregistrer
          </button>
          <button type="button" className="app-btn relief" onClick={() => setIsOpen(false)} disabled={state.busy}>Annuler</button>
        </div>
      </form>}
    </Card>
  )
}

function GmailSection({ user }) {
  const { connected: isLinked, email } = getGmailStatus(user)
  // Clerk peut croire ce Gmail connecté alors que l'envoi n'est plus accordé : seule la réponse de Google compte.
  const [check, setCheck] = useState({ state: 'checking' }) // 'checking' | 'ok' | 'refused' | 'unknown'
  const [attempt, setAttempt] = useState(0)
  // Explication de l'avertissement Google avant la redirection
  const [isConnectOpen, setIsConnectOpen] = useState(false)

  useEffect(() => {
    if (!isLinked) return undefined
    let alive = true
    checkGmail().then(
      () => { if (alive) setCheck({ state: 'ok' }) },
      (error) => { if (alive) setCheck({ state: needsGmail(error) ? 'refused' : 'unknown', message: error.message }) }
    )
    return () => { alive = false }
  }, [isLinked, attempt])

  const state = isLinked ? check.state : 'none'

  return (
    <Card id="settings-gmail" icon={Mail} tone="red" title="Envoi d’e-mails (Gmail)" className="settings-gmail">
      {state === 'checking' && <p className="settings-help" role="status"><Loader2 size={15} className="spin-animate" aria-hidden="true" /> Vérification auprès de Google…</p>}
      {state === 'unknown' && (
        <>
          <p className="settings-help" role="alert">Impossible de vérifier votre Gmail pour l’instant. Regardez votre connexion internet, puis réessayez.</p>
          <button type="button" className="app-btn relief" onClick={() => { setCheck({ state: 'checking' }); setAttempt(attempt + 1) }}>Réessayer</button>
        </>
      )}
      {state === 'ok' && (
        <>
          <p className="settings-success"><CheckCircle2 size={18} aria-hidden="true" /> <span>Connecté : vos candidatures partent de <strong translate="no">{email}</strong>.</span></p>
          <p className="settings-help">
            Pour retirer l’autorisation, rendez-vous dans les connexions de votre compte Google et supprimez douzCv.
          </p>
          <a className="app-btn relief" href={GOOGLE_PERMISSIONS_URL} target="_blank" rel="noreferrer">
            Gérer dans mon compte Google <ExternalLink size={15} aria-hidden="true" />
          </a>
        </>
      )}
      {(state === 'none' || state === 'refused') && (
        <>
          {state === 'refused' ? <p className="app-field-error" role="alert">{check.message}</p> : (
            <p className="settings-help">
              Connectez votre Gmail pour envoyer vos candidatures directement depuis douzCv : elles partent de votre adresse et apparaissent dans vos « Envoyés ».
            </p>
          )}
          <button type="button" className="app-btn relief relief--yellow" onClick={() => setIsConnectOpen(true)}>
            <Mail size={16} aria-hidden="true" /> Connecter Gmail
          </button>
        </>
      )}
      {isConnectOpen && <GmailConnectDialog returnPath="/parametres" onClose={() => setIsConnectOpen(false)} />}
    </Card>
  )
}

/** Photo de profil du compte (gardée par Clerk) : elle s'affiche aussi en haut de l'application. La photo du CV se change dans l'éditeur. */
function AccountPhoto({ user }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async (picked) => {
    setBusy(true)
    setError('')
    const source = picked && URL.createObjectURL(picked)
    try {
      const file = picked ? await avatarToBlob(source).catch(() => { throw new Error('Cette image ne s’ouvre pas. Choisissez une photo JPEG ou PNG.') }) : null
      await user.setProfileImage({ file })
      await user.reload()
      useCVStore.setState((state) => ({ guestUser: { ...state.guestUser, avatar: user.imageUrl } }))
    } catch (failure) {
      setError(failure.errors?.[0]?.longMessage || failure.message)
    } finally {
      if (source) URL.revokeObjectURL(source)
      setBusy(false)
    }
  }

  return (
    <div className="settings-photo">
      <span className="settings-avatar">
        {user.imageUrl ? <img src={user.imageUrl} alt="" /> : <UserRound size={30} aria-hidden="true" />}
        {busy && <Loader2 size={26} className="spin-animate" aria-hidden="true" />}
      </span>
      <div>
        <p className="settings-name" translate="no">{user.fullName || user.primaryEmailAddress?.emailAddress}</p>
        {user.fullName && <p className="settings-help" translate="no">{user.primaryEmailAddress?.emailAddress}</p>}
        <div className="settings-photo-actions">
          <label className={`app-btn app-btn--sm relief${busy ? ' is-busy' : ''}`}>
            <Camera size={15} aria-hidden="true" /> {user.hasImage ? 'Changer la photo' : 'Ajouter une photo'}
            <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(event) => { const [picked] = event.target.files; event.target.value = ''; if (picked) save(picked) }} />
          </label>
          {user.hasImage && <button type="button" className="app-btn app-btn--sm relief" onClick={() => askRemoval('Retirer la photo ?', () => save(null), { text: 'Vous pourrez en ajouter une autre.', label: 'Retirer' })} disabled={busy} title="Retirer la photo" aria-label="Retirer la photo"><Trash2 size={16} aria-hidden="true" /></button>}
        </div>
        <p className="settings-photo-status" role="status">{busy ? 'Un instant…' : ''}</p>
        {error && <p className="settings-help settings-photo-error" role="alert">{error}</p>}
      </div>
    </div>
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
        <AccountPhoto user={user} />
        <button type="button" className="app-btn relief settings-signout" onClick={() => stopPush().then(() => signOut({ redirectUrl: '/connexion' }))}>
          <LogOut size={16} aria-hidden="true" /> Se déconnecter
        </button>
      </section>

      <InstallSection />
      <NotificationsSection userId={user.id} />
      <GmailSection user={user} />
      <LanguageSection />
      <PasswordSection user={user} />
      <SupportSection />

      <Card id="settings-danger" icon={ShieldAlert} tone="red" title="Zone sensible" className="settings-danger">
        <p className="settings-help">Supprime définitivement vos CV (partagés compris), lettres, candidatures, discussions, e-mails envoyés et images. Votre compte reste actif.</p>
        <p className="settings-help">Sans connexion pendant 30 jours, ces données sont effacées automatiquement. Activez les notifications : nous vous prévenons les 3 derniers jours.</p>
        {erase.message && <p className="settings-help" role="status">{erase.message}</p>}
        <div>
          <button type="button" className="app-btn app-btn--danger relief relief--red" onClick={() => setConfirmErase(true)}>
            <Trash2 size={16} aria-hidden="true" /> Effacer toutes mes données
          </button>
        </div>
      </Card>

      {confirmErase && (
        <AppDialog
          title="Effacer toutes vos données ?"
          description="Vos CV (Mes CV et CV partagés compris), lettres, candidatures, discussions, historique d’e-mails et images seront supprimés. Cette action est irréversible."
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
