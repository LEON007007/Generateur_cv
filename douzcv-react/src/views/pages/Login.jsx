import React, { useState } from 'react'
import { useNavigate, useLocation, Link, Navigate } from 'react-router-dom'
import { SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react'
import { useSyncStatus } from '../../models/syncStatusStore'
import { ArrowRight, LogOut, Trash2 } from 'lucide-react'
import { deleteAllMyData } from '../../controllers/accountDataController'
import BrandLogo from '../components/BrandLogo'

const SYNC_LABELS = {
  loading: 'Chargement de vos données…',
  pending: 'Modifications en attente…',
  saving: 'Enregistrement…',
  saved: 'Vos données sont enregistrées dans votre compte.',
  error: 'Erreur de synchronisation'
}

function SignedInPanel() {
  const navigate = useNavigate()
  const { user } = useUser()
  const { signOut } = useClerk()
  const { status, error, flush, retry } = useSyncStatus()
  const [isErasing, setIsErasing] = useState(false)
  const [eraseMessage, setEraseMessage] = useState('')

  // Repartir de zéro : supprime définitivement les données de CE compte uniquement.
  const handleEraseAll = async () => {
    const confirmed = window.confirm(
      'Supprimer définitivement votre CV, votre lettre de motivation, vos candidatures et vos images ?\n\nCette action est irréversible. Votre compte reste actif avec un CV vide.'
    )
    if (!confirmed) return
    setIsErasing(true)
    setEraseMessage('')
    try {
      await flush()
      await deleteAllMyData(user.id)
      retry() // recharge le compte : un CV vide est recréé
      setEraseMessage('Toutes vos données ont été effacées.')
    } catch (eraseError) {
      setEraseMessage(eraseError.message)
    } finally {
      setIsErasing(false)
    }
  }

  return (
    <>
      <h1 className="login-main-title">Bon retour.</h1>
      <p className="login-main-subtitle">
        Connecté en tant que <strong>{user?.fullName || user?.primaryEmailAddress?.emailAddress}</strong>.
      </p>
      <div className="login-form-fields">
        <button type="button" className="login-submit-btn" onClick={() => navigate('/modeles')}>
          <span>Continuer vers mes CV</span>
          <div className="login-submit-icon"><ArrowRight size={16} /></div>
        </button>
        <button type="button" className="login-secondary-btn" onClick={() => signOut({ redirectUrl: '/connexion' })}>
          <LogOut size={15} aria-hidden="true" />
          <span>Se déconnecter</span>
        </button>
        <p className={`login-security-note${status === 'error' ? ' is-error' : ''}`} role="status">
          {SYNC_LABELS[status] || ''}{status === 'error' && error ? ` : ${error}` : ''}
        </p>
        <button type="button" className="login-danger-btn" onClick={handleEraseAll} disabled={isErasing}>
          <Trash2 size={15} aria-hidden="true" />
          <span>{isErasing ? 'Suppression…' : 'Effacer toutes mes données'}</span>
        </button>
        {eraseMessage && <p className="login-security-note" role="status">{eraseMessage}</p>}
      </div>
    </>
  )
}

const clerkAppearance = {
  elements: {
    rootBox: { width: '100%' },
    cardBox: { width: '100%', boxShadow: 'none', border: '1px solid var(--color-border)' }
  }
}

export default function Login({ mode = 'sign-in' }) {
  const { isLoaded, isSignedIn } = useAuth()
  const location = useLocation()
  const isSignUp = mode === 'sign-up'
  // Sous-étape Clerk : /connexion/sso-callback, /inscription/protect-check, etc.
  const isClerkStep = /^\/(connexion|inscription)\/.+/.test(location.pathname)
  // Après connexion, retour à la page demandée (sinon la galerie de modèles).
  const redirectTo = typeof location.state?.from === 'string' && location.state.from.startsWith('/') ? location.state.from : '/modeles'

  return (
    <div className="login-standalone-page">
      <div className="login-card-container">
        <div className="login-left-panel">
          <div className="login-mesh-bg"></div>
          <div className="login-art-overlay"></div>
          <div className="login-quote-container">
            <h2 className="login-quote-text">Votre parcours mérite un CV à la hauteur.</h2>
          </div>
        </div>

        <div className="login-right-panel">
          <div className="login-right-header">
            <Link to="/page_accueil/index.html" className="login-brand-logo" aria-label="douzCv, accueil">
              <BrandLogo size={34} />
            </Link>
          </div>

          <div className="login-form-center">
            {!isLoaded && <p className="login-main-subtitle" role="status">Chargement…</p>}
            {/* Connexion terminée pendant une étape Clerk (retour Google…) : on entre dans l'application. */}
            {isLoaded && isSignedIn && isClerkStep && <Navigate to={redirectTo} replace />}
            {isLoaded && isSignedIn && !isClerkStep && <SignedInPanel />}
            {isLoaded && !isSignedIn && (
              <>
                <h1 className="login-main-title">{isSignUp ? 'Créer un compte.' : 'Bienvenue.'}</h1>
                <p className="login-main-subtitle">
                  {isSignUp
                    ? 'Créez votre compte pour enregistrer vos CV, lettres et candidatures.'
                    : 'Connectez-vous pour retrouver vos CV, lettres et candidatures sur tous vos appareils.'}
                </p>
                {isSignUp ? (
                  <SignUp
                    routing="path"
                    path="/inscription"
                    signInUrl="/connexion"
                    fallbackRedirectUrl={redirectTo}
                    signInFallbackRedirectUrl={redirectTo}
                    appearance={clerkAppearance}
                  />
                ) : (
                  <SignIn
                    routing="path"
                    path="/connexion"
                    signUpUrl="/inscription"
                    fallbackRedirectUrl={redirectTo}
                    signUpFallbackRedirectUrl={redirectTo}
                    appearance={clerkAppearance}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
