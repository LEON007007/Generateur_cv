import React, { useEffect } from 'react'
import { useLocation, Link, Navigate } from 'react-router-dom'
import { SignIn, SignUp, useAuth } from '@clerk/react'
import { ArrowLeft, FileText, Search, Send, ShieldCheck } from 'lucide-react'
import { keepGoogleGrantOnSignIn } from '../../models/googleGrant'
import BrandLogo from '../components/BrandLogo'
import LogoLoader from '../components/LogoLoader'
import '../styles/auth.css'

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

// Dans l'ordre où cela se passe : le trait qui relie les étapes suit le parcours.
const AUTH_STEPS = [
  { icon: FileText, title: 'Votre CV', text: '12 modèles, et l’IA pour bien le dire.' },
  { icon: Search, title: 'Vos offres', text: 'Lues sur plus de 50 sites d’emploi en Afrique.' },
  { icon: Send, title: 'Vos candidatures', text: 'Envoyées chaque matin, si vous le voulez.' }
]

export default function Login({ mode = 'sign-in' }) {
  const { isLoaded, isSignedIn } = useAuth()
  const location = useLocation()
  const isSignUp = mode === 'sign-up'
  // Sous-étape Clerk : /connexion/sso-callback, /inscription/protect-check, etc.
  const isClerkStep = /^\/(connexion|inscription)\/.+/.test(location.pathname)
  // Contrôle anti-robot de Clerk : sans titre ni texte, la carte resterait vide pendant qu'il travaille.
  const isRobotCheck = isClerkStep && location.pathname.includes('/protect-check')
  // Après connexion, retour à la page demandée (sinon la galerie de modèles).
  const redirectTo = typeof location.state?.from === 'string' && location.state.from.startsWith('/') ? location.state.from : '/modeles'
  const showAuthTabs = isLoaded && !isSignedIn && !isClerkStep

  // Page statique : le document ne défile pas et son fond est bleu nuit tant que la connexion est affichée.
  useEffect(() => {
    document.documentElement.classList.add('auth-route')
    return () => document.documentElement.classList.remove('auth-route')
  }, [])

  useEffect(() => { if (isLoaded) keepGoogleGrantOnSignIn(window.Clerk) }, [isLoaded])

  // Page entière : la photo occupe tout le fond, le formulaire est posé par-dessus
  // dans une carte translucide qui laisse deviner l'image.
  return (
    <div className="auth-page">
      <div className="auth-backdrop" aria-hidden="true" />
      {/* Ordinateur : grand tampon au trait, sur le mur sombre. C'est lui qu'on devine à travers la vitre du formulaire. */}
      <svg className="auth-seal" viewBox="0 0 64 64" fill="none" stroke="#FFE14D" aria-hidden="true">
        <circle cx="32" cy="32" r="30" strokeWidth="1.6" />
        <circle cx="32" cy="32" r="25.6" strokeWidth=".8" strokeDasharray="2.4 2.4" />
        <path d="M22 17h10.5c9 0 15.5 6.3 15.5 15s-6.5 15-15.5 15H22Zm7 7v16h3.5c5 0 8.3-3.2 8.3-8s-3.3-8-8.3-8Z" strokeWidth=".9" />
      </svg>

      <header className="auth-topbar">
        <a href="/" className="login-brand-logo" aria-label="douzCv, accueil">
          <BrandLogo size={34} variant="dark" />
        </a>
        <a href="/" className="auth-back-link">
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
              <div className="auth-loading" role="status"><LogoLoader label="Chargement…" light /></div>
            )}
            {/* Connexion terminée pendant une étape Clerk (retour Google…) : on entre dans l'application. */}
            {isLoaded && isSignedIn && isClerkStep && <Navigate to={redirectTo} replace />}
            {/* Déjà connecté : compte et déconnexion sont dans les Paramètres */}
            {isLoaded && isSignedIn && !isClerkStep && <Navigate to={redirectTo} replace />}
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
                {isRobotCheck && (
                  <>
                    <h1 className="login-main-title">Petite vérification.</h1>
                    <p className="login-main-subtitle auth-robot-text">On s’assure que vous n’êtes pas un robot. Gardez cette page ouverte, cela peut prendre une minute.</p>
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
                {isRobotCheck && (
                  <Link to={isSignUp ? '/inscription' : '/connexion'} state={location.state} className="auth-restart">Ça bloque ? Tout recommencer</Link>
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
          <h2 className="auth-brief-title">Votre prochain poste commence ici.</h2>
          <ol className="auth-brief-steps">
            {AUTH_STEPS.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <span className="auth-brief-icon" aria-hidden="true"><Icon size={18} strokeWidth={2.3} /></span>
                <span><strong>{title}</strong> {text}</span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  )
}
