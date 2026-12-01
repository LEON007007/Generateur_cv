import React, { useEffect, useState } from 'react'
import { useNavigate, useLocation, Link, Navigate } from 'react-router-dom'
import { SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react'
import { useSyncStatus } from '../../models/syncStatusStore'
import { ArrowLeft, ArrowRight, BriefcaseBusiness, LayoutTemplate, LogOut, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { deleteAllMyData } from '../../controllers/accountDataController'
import BrandLogo from '../components/BrandLogo'
import '../styles/auth.css'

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

// Formulaire Clerk intégré au thème « dossier de mission » : sans carte ni titre en double
// (le titre est celui de la page), boutons encre/jaune, champs à bord net.
const clerkAppearance = {
  variables: {
    colorPrimary: '#0B1320',
    colorPrimaryForeground: '#FFE14D',
    colorForeground: '#0B1320',
    colorMutedForeground: '#566273',
    colorBackground: '#FFFDF8',
    colorInput: '#FFFFFF',
    colorInputForeground: '#0B1320',
    colorBorder: 'rgba(11, 19, 32, 0.22)',
    colorRing: '#FFE14D',
    colorDanger: '#B42318',
    borderRadius: '10px',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: '15px'
  },
  elements: {
    rootBox: { width: '100%' },
    cardBox: { width: '100%', maxWidth: '100%', boxShadow: 'none', border: 'none', borderRadius: 0, background: 'transparent' },
    card: { padding: 0, boxShadow: 'none', border: 'none', background: 'transparent', gap: '22px' },
    header: { display: 'none' },
    // Le changement Connexion / Inscription se fait par les onglets en haut du formulaire.
    footerAction: { display: 'none' },
    footer: { background: 'transparent' }
    // Boutons, champs et séparateur : voir auth.css (Clerk trace ses contours en box-shadow).
  }
}

const AUTH_PERKS = [
  { icon: LayoutTemplate, text: '12 modèles professionnels, prêts pour l’impression A4' },
  { icon: Sparkles, text: 'Assistant IA pour rédiger et corriger vos textes' },
  { icon: BriefcaseBusiness, text: 'Offres d’emploi au Cameroun et suivi de vos candidatures' }
]

export default function Login({ mode = 'sign-in' }) {
  const { isLoaded, isSignedIn } = useAuth()
  const location = useLocation()
  const isSignUp = mode === 'sign-up'
  // Sous-étape Clerk : /connexion/sso-callback, /inscription/protect-check, etc.
  const isClerkStep = /^\/(connexion|inscription)\/.+/.test(location.pathname)
  // Après connexion, retour à la page demandée (sinon la galerie de modèles).
  const redirectTo = typeof location.state?.from === 'string' && location.state.from.startsWith('/') ? location.state.from : '/modeles'
  const showAuthTabs = isLoaded && !isSignedIn && !isClerkStep

  // Page statique : le document ne défile pas et son fond est bleu nuit tant que la connexion est affichée.
  useEffect(() => {
    document.documentElement.classList.add('auth-route')
    return () => document.documentElement.classList.remove('auth-route')
  }, [])

  // Page entière : la photo occupe tout le fond, le formulaire est posé par-dessus
  // dans une carte translucide qui laisse deviner l'image.
  return (
    <div className="auth-page">
      <div className="auth-backdrop" aria-hidden="true" />

      <header className="auth-topbar">
        <a href="/page_accueil/index.html" className="login-brand-logo" aria-label="douzCv, accueil">
          <BrandLogo size={34} variant="dark" />
        </a>
        <a href="/page_accueil/index.html" className="auth-back-link">
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Accueil</span>
        </a>
      </header>

      <div className="auth-layout">
        {/* ── Formulaire ─────────────────────────────────────────── */}
        <main className="auth-panel">
          {/* Tampon posé sur le coin du dossier */}
          <div className="auth-stamp" aria-hidden="true">
            <span>Prêt</span>
            <span>à envoyer</span>
          </div>

          {/* Contenu de la carte : la page ne défile jamais ; sur un très petit écran,
              c'est ce contenu qui défile (le tampon, hors de ce bloc, n'est pas rogné). */}
          <div className="auth-panel-scroll">
          <div className="auth-panel-body">
            {showAuthTabs && (
              <nav className="auth-tabs" aria-label="Connexion ou inscription">
                <Link to="/connexion" state={location.state} className={`auth-tab${!isSignUp ? ' is-active' : ''}`} aria-current={!isSignUp ? 'page' : undefined}>
                  Se connecter
                </Link>
                <Link to="/inscription" state={location.state} className={`auth-tab${isSignUp ? ' is-active' : ''}`} aria-current={isSignUp ? 'page' : undefined}>
                  Créer un compte
                </Link>
              </nav>
            )}

            {!isLoaded && (
              <div className="auth-loading" role="status">
                <span className="auth-loading-dot" aria-hidden="true" />
                Chargement…
              </div>
            )}
            {/* Connexion terminée pendant une étape Clerk (retour Google…) : on entre dans l'application. */}
            {isLoaded && isSignedIn && isClerkStep && <Navigate to={redirectTo} replace />}
            {isLoaded && isSignedIn && !isClerkStep && <SignedInPanel />}
            {isLoaded && !isSignedIn && (
              <>
                {!isClerkStep && (
                  <>
                    <h1 className="login-main-title">{isSignUp ? 'Créer un compte.' : 'Bon retour.'}</h1>
                    <p className="login-main-subtitle">
                      {isSignUp
                        ? 'Un compte gratuit pour enregistrer vos CV, lettres et candidatures.'
                        : 'Retrouvez vos CV, lettres et candidatures sur tous vos appareils.'}
                    </p>
                  </>
                )}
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

          <p className="auth-privacy">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>Vos données sont privées : vous seul y avez accès.</span>
          </p>
          </div>
        </main>

        {/* ── Accroche posée sur la photo ────────────────────────── */}
        <aside className="auth-brief" aria-label="douzCv en bref">
          <p className="auth-brief-eyebrow">Dossier n° 01 · Candidature</p>
          <h2 className="auth-brief-title">
            Votre parcours mérite un CV <mark>à la hauteur.</mark>
          </h2>
          <ul className="auth-brief-perks">
            {AUTH_PERKS.map(({ icon: Icon, text }) => (
              <li key={text}>
                <span className="auth-brief-perk-icon" aria-hidden="true"><Icon size={16} strokeWidth={2.4} /></span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  )
}
