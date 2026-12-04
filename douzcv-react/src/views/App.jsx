import React from 'react'
import { Routes, Route, Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth, useUser } from '@clerk/react'
import { User, ArrowLeft, LayoutGrid, PencilLine, FileText, BriefcaseBusiness, Files, Lock, LockOpen } from 'lucide-react'
import { useCVStore } from '../models/cvStore'
import { useSyncStatus } from '../models/syncStatusStore'
import './styles/mobile-navigation.css'
import './styles/mes-cv.css'
import BrandLogo from './components/BrandLogo'
import Guide from './components/Guide'
import { hasSeenTour, syncSeenToursToAccount, useGuide } from '../models/guideStore'
import { getTour, POSES, tourForPath, WELCOME_TOUR_ID } from '../models/guideTours'
import { loadGuideVoices, warmUpGuide } from '../models/guideSounds'

// Chaque page est téléchargée seulement quand on l'ouvre : l'application démarre plus vite.
const Templates = React.lazy(() => import('./pages/Templates'))
const Editor = React.lazy(() => import('./pages/Editor'))
const Export = React.lazy(() => import('./pages/Export'))
const CoverLetter = React.lazy(() => import('./pages/CoverLetter'))
const Login = React.lazy(() => import('./pages/Login'))
const Applications = React.lazy(() => import('./pages/Applications'))
const MyCvs = React.lazy(() => import('./pages/MyCvs'))
const Settings = React.lazy(() => import('./pages/Settings'))

// Cadenas de l'espace Candidatures : fermé tant que les conditions ne sont pas remplies, ouvert et vert ensuite.
const ApplicationsLockIcon = ({ locked, size }) => (
  locked
    ? <Lock size={size} aria-hidden="true" className="header-nav-lock" />
    : <LockOpen size={size} aria-hidden="true" className="header-nav-lock is-unlocked" />
)

// Cadenas ouvert dès qu'un CV de Mes CV est choisi pour les candidatures.
const selectApplicationsLocked = (state) => !state.applicationCv

const Navigation = () => {
  const location = useLocation()
  const selectedTemplate = useCVStore((state) => state.selectedTemplate)
  const isApplicationsLocked = useCVStore(selectApplicationsLocked)
  const isActive = (path) => location.pathname === path

  return (
    <nav className="header-nav">
      {/* 1. Bouton Retour à la Page d'accueil HTML/CSS/JS */}
      <a 
        href="/"
          className="header-nav-link header-home-link"
        style={{ 
          color: 'var(--color-text-main)', 
          display: 'flex', 
          alignItems: 'center', 
          gap: '5px',
          fontWeight: '600'
        }}
        title="Retourner à la page d'accueil"
      >
        <ArrowLeft size={14} color="var(--color-accent-ink)" />
        <span>Accueil</span>
      </a>

      {/* 2. Modèles */}
      <Link 
        to="/modeles"
        className={`header-nav-link${(isActive('/') || isActive('/modeles') || isActive('/templates')) ? ' is-active' : ''}`}
        aria-current={(isActive('/') || isActive('/modeles') || isActive('/templates')) ? 'page' : undefined}
      >
        Modèles
      </Link>
      <Link
        to="/mes-cv"
        className={`header-nav-link${isActive('/mes-cv') ? ' is-active' : ''}`}
        aria-current={isActive('/mes-cv') ? 'page' : undefined}
      >
        Mes CV
      </Link>
      <Link
        to="/candidatures"
        className={`header-nav-link${isActive('/candidatures') ? ' is-active' : ''}`}
        aria-current={isActive('/candidatures') ? 'page' : undefined}
      >
        <ApplicationsLockIcon locked={isApplicationsLocked} size={13} />
        Mes candidatures
        <span className="sr-only">{isApplicationsLocked ? ' (verrouillé)' : ' (débloqué)'}</span>
      </Link>

      {/* 3. Éditeur (appears when a template is selected) */}
      {selectedTemplate && (
        <>
          <Link 
            to="/editeur" 
            className={`header-nav-link${isActive('/editeur') ? ' is-active' : ''}`}
            aria-current={isActive('/editeur') ? 'page' : undefined}
          >
            Éditeur
          </Link>
          <Link 
            to="/lettre-motivation" 
            className={`header-nav-link${isActive('/lettre-motivation') ? ' is-active' : ''}`}
            aria-current={isActive('/lettre-motivation') ? 'page' : undefined}
          >
            Lettre
          </Link>
        </>
      )}
    </nav>
  )
}

// Barre d'onglets en bas d'écran (mobile et tablette) : navigation au pouce.
const MOBILE_TABS = [
  { to: '/modeles', label: 'Modèles', icon: LayoutGrid, paths: ['/', '/modeles', '/templates'] },
  { to: '/editeur', label: 'Éditeur', icon: PencilLine, paths: ['/editeur', '/exporter'] },
  { to: '/lettre-motivation', label: 'Lettre', icon: FileText, paths: ['/lettre-motivation'] },
  { to: '/mes-cv', label: 'Mes CV', icon: Files, paths: ['/mes-cv'] },
  { to: '/candidatures', label: 'Candidatures', icon: BriefcaseBusiness, paths: ['/candidatures'], lockable: true }
]

const MobileTabBar = () => {
  const location = useLocation()
  const isApplicationsLocked = useCVStore(selectApplicationsLocked)

  return (
    <nav className="mobile-tabbar" aria-label="Navigation principale">
      {MOBILE_TABS.map(({ to, label, icon: Icon, paths, lockable }) => {
        const isCurrent = paths.includes(location.pathname)
        const isLocked = lockable && isApplicationsLocked
        return (
          <Link
            key={to}
            to={to}
            className={`mobile-tabbar-link${isCurrent ? ' is-active' : ''}`}
            aria-current={isCurrent ? 'page' : undefined}
          >
            <span className="mobile-tabbar-icon" aria-hidden="true">
              <Icon size={20} strokeWidth={2.2} />
              {isLocked && <Lock size={11} strokeWidth={3} className="mobile-tabbar-lock" />}
            </span>
            <span className="mobile-tabbar-label">{label}</span>
            {isLocked && <span className="sr-only"> (verrouillé)</span>}
          </Link>
        )
      })}
    </nav>
  )
}

const SYNC_INDICATOR = {
  loading: { label: 'Chargement…', color: '#8a97a3' },
  pending: { label: 'Modifié', color: '#c9902b' },
  saving: { label: 'Enregistrement…', color: '#0e8fb3' },
  saved: { label: 'Enregistré', color: '#2e8b57' },
  error: { label: 'Erreur de synchro', color: '#a3333d' }
}

// Petit indicateur de synchronisation avec le compte (masqué en mode invité).
const SyncIndicator = () => {
  const { status, error } = useSyncStatus()
  const indicator = SYNC_INDICATOR[status]
  if (!indicator) return null
  return (
    <span
      role="status"
      title={status === 'error' ? error : indicator.label}
      style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}
    >
      <span aria-hidden="true" style={{ width: '8px', height: '8px', borderRadius: '50%', background: indicator.color }} />
      <span className="sync-indicator-label">{indicator.label}</span>
    </span>
  )
}

// Guide prêt = voix de la première note et images de Léon chargées. Le guide ne s'ouvre qu'à ce
// moment-là : la note apparaît et Léon parle au même instant. Sur une connexion lente, on n'attend pas
// indéfiniment : 10 s pour l'ouverture automatique, 2,5 s après un clic sur « ? » (Léon écrit alors sans voix).
const GUIDE_READY_AUTO_MS = 10000
const GUIDE_READY_CLICK_MS = 2500
const prepareTour = (tour) => {
  if (!tour) return Promise.resolve()
  const steps = tour.steps()
  const first = POSES[steps[0]?.pose]
  const rest = steps.slice(1).flatMap((step) => [POSES[step.pose]?.src, POSES[step.pose]?.talk])
  warmUpGuide({ voiceKeys: [`${tour.id}-02`], images: rest }) // la suite, sans attendre
  return warmUpGuide({ voiceKeys: [`${tour.id}-01`], images: [first?.src, first?.talk] })
}
const openTourWhenReady = (startGuide, tourId, options, maxWait = GUIDE_READY_AUTO_MS) => {
  const cap = new Promise((resolve) => { window.setTimeout(resolve, maxWait) })
  return Promise.race([prepareTour(getTour(tourId)), cap]).then(() => {
    if (!useGuide.getState().tourId) startGuide(tourId, options)
  })
}

const Header = () => {
  const syncStatus = useSyncStatus((state) => state.status)
  const guestUser = useCVStore((state) => state.guestUser)
  const userName = guestUser?.name || 'Invité'
  const location = useLocation()
  const applicationsLocked = useCVStore(selectApplicationsLocked)
  const startGuide = useGuide((state) => state.start)
  const openGuide = () => openTourWhenReady(startGuide, tourForPath(location.pathname, { applicationsLocked })?.id || WELCOME_TOUR_ID, undefined, GUIDE_READY_CLICK_MS)

  return (
    <header className="app-header">
      <div className="header-left">
        {/* Logo links back to HTML/CSS/JS Landing page */}
        <a href="/" className="header-logo" title="Retourner à l'accueil" aria-label="douzCv, accueil">
          <BrandLogo size={38} />
        </a>
        <Navigation />
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <SyncIndicator />

        {/* Aide : relance le guide de la page (ou la visite complète). */}
        {syncStatus !== 'signed-out' && (
          <button
            type="button"
            className="guide-help-button"
            onClick={openGuide}
            title="Aide : lancer le guide"
            aria-label="Aide : lancer le guide de cette page"
          >
            ?
          </button>
        )}

        {/* User Guest Account Badge with Name */}
        <Link
          to="/parametres"
          className="user-account-badge"
          title={syncStatus === 'signed-out' ? 'Se connecter' : 'Paramètres du compte'}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '4px 12px 4px 5px',
            borderRadius: '999px',
            background: 'rgba(27, 48, 65, 0.05)',
            border: '1px solid rgba(27, 48, 65, 0.12)',
            color: 'var(--color-text-main)',
            fontSize: '13px',
            fontWeight: '700',
            textDecoration: 'none',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{
            width: '26px',
            height: '26px',
            borderRadius: '50%',
            background: 'var(--color-coral)',
            color: '#0B1320',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0
          }}>
            {guestUser?.avatar ? (
              <img src={guestUser.avatar} alt={userName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <User size={15} />
            )}
          </div>
          <span style={{ maxWidth: '130px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {userName}
          </span>
        </Link>
      </div>
    </header>
  )
}

const HomeRedirect = () => {
  React.useEffect(() => {
    window.location.replace('/')
  }, [])
  return null
}

const gateStyle = { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', padding: '40px 20px', textAlign: 'center', color: 'var(--color-text-main)' }

// Chargement trop long (service de connexion injoignable, réseau coupé…) : au lieu d'un écran
// « Chargement… » sans fin, on explique et on propose de recharger.
const SLOW_LOADING_MS = 15000
export const LoadingGate = ({ label = 'Chargement…' }) => {
  const [isSlow, setIsSlow] = React.useState(false)
  React.useEffect(() => {
    const timer = window.setTimeout(() => setIsSlow(true), SLOW_LOADING_MS)
    return () => window.clearTimeout(timer)
  }, [])
  if (!isSlow) return <div style={gateStyle} role="status">{label}</div>
  return (
    <div style={gateStyle} role="alert">
      <p style={{ fontWeight: 700 }}>Le chargement prend plus de temps que prévu.</p>
      <p style={{ color: 'var(--color-text-muted)', maxWidth: '440px' }}>
        Le service de connexion ne répond pas. Vérifiez votre connexion internet, puis rechargez la page.
      </p>
      <button type="button" className="login-secondary-btn" style={{ width: 'auto' }} onClick={() => window.location.reload()}>Recharger</button>
    </div>
  )
}

// Pages réservées aux utilisateurs connectés, affichées une fois leurs données chargées.
const RequireAccount = ({ children }) => {
  const { isLoaded, isSignedIn } = useAuth()
  const location = useLocation()
  const { hydrated, status, error, retry } = useSyncStatus()

  if (!isLoaded) return <LoadingGate />
  if (!isSignedIn) return <Navigate to="/connexion" replace state={{ from: location.pathname }} />
  if (!hydrated && status === 'error') {
    return (
      <div style={gateStyle} role="alert">
        <p style={{ fontWeight: 700 }}>Impossible de charger vos données.</p>
        <p style={{ color: 'var(--color-text-muted)', maxWidth: '480px' }}>{error}</p>
        <button type="button" className="login-secondary-btn" style={{ width: 'auto' }} onClick={retry}>Réessayer</button>
      </div>
    )
  }
  if (!hydrated) return <LoadingGate label="Chargement de vos données…" />
  return children
}

// Guide automatique, réservé aux comptes qui viennent d'être créés : visite complète, puis guide de
// chaque page à la première visite. Obligatoire jusqu'à la dernière étape. Un guide terminé est
// enregistré dans le compte (Clerk) : il ne revient pas après une déconnexion ni sur un autre
// appareil ou navigateur. Un compte existant n'a jamais de guide automatique ; le bouton « ? »
// le relance quand on veut, et on peut alors le fermer.
const NEW_ACCOUNT_MS = 3 * 24 * 60 * 60 * 1000
// Comptes créés avant la mise en service du guide mémorisé dans le compte : ce sont des comptes
// existants, déjà accompagnés ; le guide ne s'ouvre plus tout seul pour eux, sur aucun navigateur.
const GUIDE_ACCOUNT_MEMORY_SINCE = Date.parse('2026-12-01T16:30:00Z')
const GuideAutoStart = () => {
  const location = useLocation()
  const { isLoaded, isSignedIn, user } = useUser()
  const hydrated = useSyncStatus((state) => state.hydrated)
  const applicationsLocked = useCVStore(selectApplicationsLocked)
  const tourId = useGuide((state) => state.tourId)
  const startGuide = useGuide((state) => state.start)
  // Une page déjà traitée ne relance pas de guide (ex. : après la fermeture d'un guide).
  const handled = React.useRef('')

  // Un guide terminé dans ce navigateur mais absent du compte y est recopié (autres appareils).
  React.useEffect(() => {
    if (isLoaded && isSignedIn && user) syncSeenToursToAccount(user)
  }, [isLoaded, isSignedIn, user])

  // Liste des voix (quelques octets) lue dès le démarrage, en parallèle de la connexion :
  // la voix de Léon peut se télécharger dès que le compte est connu.
  React.useEffect(() => { loadGuideVoices() }, [])

  // Nouveau compte : la voix et les images du guide se chargent pendant que l'application
  // récupère les données, pour que Léon apparaisse et parle dès que la page est prête.
  React.useEffect(() => {
    if (!isLoaded || !isSignedIn || !user) return
    const createdAt = user.createdAt ? new Date(user.createdAt).getTime() : 0
    if (createdAt < GUIDE_ACCOUNT_MEMORY_SINCE || Date.now() - createdAt > NEW_ACCOUNT_MS) return
    const tour = hasSeenTour(user, WELCOME_TOUR_ID) ? tourForPath(location.pathname, { applicationsLocked }) : getTour(WELCOME_TOUR_ID)
    if (!tour || hasSeenTour(user, tour.id)) return
    prepareTour(tour)
  }, [isLoaded, isSignedIn, user, location.pathname, applicationsLocked])

  React.useEffect(() => {
    if (!isLoaded || !isSignedIn || !user || !hydrated || tourId) return undefined
    const key = `${location.pathname}:${applicationsLocked}`
    if (handled.current === key) return undefined
    // Court délai : la page a le temps d'afficher les éléments que le guide montre.
    const timer = window.setTimeout(() => {
      if (useGuide.getState().tourId) return
      handled.current = key
      const createdAt = user.createdAt ? new Date(user.createdAt).getTime() : 0
      if (createdAt < GUIDE_ACCOUNT_MEMORY_SINCE || Date.now() - createdAt > NEW_ACCOUNT_MS) return
      if (!hasSeenTour(user, WELCOME_TOUR_ID)) {
        openTourWhenReady(startGuide, WELCOME_TOUR_ID, { mandatory: true, user })
        return
      }
      const pageTour = tourForPath(location.pathname, { applicationsLocked })
      if (pageTour && !hasSeenTour(user, pageTour.id)) {
        openTourWhenReady(startGuide, pageTour.id, { mandatory: true, user })
      }
    }, 400)
    return () => window.clearTimeout(timer)
  }, [isLoaded, isSignedIn, user, hydrated, tourId, location.pathname, applicationsLocked, startGuide])

  return null
}

const AppContent = () => {
  const location = useLocation()
  // Les étapes Clerk (retour Google, vérifications…) sont des sous-chemins : /connexion/…, /inscription/…
  const isAuthPage = /^\/(connexion|inscription|login)(\/|$)/.test(location.pathname)
  const protect = (element) => <RequireAccount>{element}</RequireAccount>

  return (
    <div className={isAuthPage ? undefined : 'app-shell'} style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {!isAuthPage && <Header />}
      {!isAuthPage && <MobileTabBar />}
      {!isAuthPage && <GuideAutoStart />}
      {!isAuthPage && <Guide />}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <React.Suspense fallback={<LoadingGate label="Chargement de la page…" />}>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/accueil" element={<HomeRedirect />} />
          <Route path="/modeles" element={protect(<Templates />)} />
          <Route path="/candidatures" element={protect(<Applications />)} />
          <Route path="/mes-cv" element={protect(<MyCvs />)} />
          <Route path="/parametres" element={protect(<Settings />)} />
          <Route path="/suivi" element={<Navigate to="/candidatures" replace />} />
          <Route path="/templates" element={protect(<Templates />)} />
          <Route path="/editeur" element={protect(<Editor />)} />
          <Route path="/exporter" element={protect(<Export />)} />
          <Route path="/lettre-motivation" element={protect(<CoverLetter />)} />
          <Route path="/connexion/*" element={<Login mode="sign-in" />} />
          <Route path="/inscription/*" element={<Login mode="sign-up" />} />
          <Route path="/login" element={<Navigate to="/connexion" replace />} />
        </Routes>
        </React.Suspense>
      </main>
    </div>
  )
}

// Le routeur (BrowserRouter) est fourni par main.jsx, autour de Clerk.
export default function App() {
  return <AppContent />
}
