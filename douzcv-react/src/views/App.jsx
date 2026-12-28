import React from 'react'
import { Routes, Route, Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth, useUser } from '@clerk/react'
import { User, ArrowLeft, LayoutGrid, PencilLine, FileText, BriefcaseBusiness, Files, Lock, LockOpen, Users } from 'lucide-react'
import { useCVStore } from '../models/cvStore'
import { useSyncStatus } from '../models/syncStatusStore'
import './styles/mobile-navigation.css'
import './styles/mes-cv.css'
import './styles/loading.css'
import './styles/recrutement.css'
import BrandLogo from './components/BrandLogo'
import AppDialog from './components/AppDialog'
import ConnectionTrouble from './components/ConnectionTrouble'
import Guide from './components/Guide'
import NotificationAsk from './components/NotificationAsk'
import NotificationBell from './components/NotificationBell'
import { hasSeenTour, syncSeenToursToAccount, useGuide } from '../models/guideStore'
import { getTour, POSES, tourForPath, WELCOME_TOUR_ID } from '../models/guideTours'
import { loadGuideVoices, warmUpGuide } from '../models/guideSounds'

import Templates from './pages/Templates'
import Editor from './pages/Editor'
import Export from './pages/Export'
import CoverLetter from './pages/CoverLetter'
import Login from './pages/Login'
import Applications from './pages/Applications'
import MyCvs from './pages/MyCvs'
import Settings from './pages/Settings'
import Recrutement from './pages/Recrutement'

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
  { to: '/candidatures', label: 'Candidatures', icon: BriefcaseBusiness, paths: ['/candidatures'], lockable: true },
  { to: '/lettre-motivation', label: 'Lettre', icon: FileText, paths: ['/lettre-motivation'] },
  { to: '/mes-cv', label: 'Mes CV', icon: Files, paths: ['/mes-cv'] }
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
  error: { label: 'Erreur de synchro', color: '#a3333d' },
  conflict: { label: 'Non enregistré', color: '#a3333d' }
}

// Brouillon modifié ailleurs : l'utilisateur choisit la version gardée, rien n'est écrasé sans son accord.
const SyncConflictDialog = ({ onClose }) => {
  const { retry, keepLocal } = useSyncStatus()
  return (
    <AppDialog
      title="Votre CV a changé ailleurs"
      description="Il a été modifié dans un autre onglet ou sur un autre appareil. Pour ne rien écraser, vos modifications faites ici ne sont plus enregistrées."
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="app-btn app-btn--ghost" onClick={keepLocal}>Garder cette version</button>
          <button type="button" className="app-btn app-btn--primary" data-autofocus onClick={retry}>Charger la dernière version</button>
        </>
      )}
    >
      <p>« Charger la dernière version » remplace ce que vous voyez ici. « Garder cette version » remplace celle enregistrée ailleurs.</p>
    </AppDialog>
  )
}

// Petit indicateur de synchronisation avec le compte (masqué en mode invité).
const SyncIndicator = () => {
  const { status, error } = useSyncStatus()
  const [conflictHidden, setConflictHidden] = React.useState(false)
  React.useEffect(() => { if (status !== 'conflict') setConflictHidden(false) }, [status])
  const indicator = SYNC_INDICATOR[status]
  if (!indicator) return null
  if (status === 'conflict') {
    return (
      <>
        <button type="button" className="sync-conflict-btn" onClick={() => setConflictHidden(false)} title={error}>
          <span aria-hidden="true" style={{ width: '8px', height: '8px', borderRadius: '50%', background: indicator.color }} />
          <span className="sync-indicator-label">{indicator.label}</span>
        </button>
        {!conflictHidden && <SyncConflictDialog onClose={() => setConflictHidden(true)} />}
      </>
    )
  }
  return (
    <span
      role="status"
      className={`sync-indicator is-${status}`}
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

// Aide : relance le guide de la page (ou la visite complète). Aussi dans l'en-tête de Recrutement.
const GuideHelpButton = () => {
  const syncStatus = useSyncStatus((state) => state.status)
  const { pathname } = useLocation()
  const applicationsLocked = useCVStore(selectApplicationsLocked)
  const startGuide = useGuide((state) => state.start)
  if (syncStatus === 'signed-out') return null
  return (
    <button
      type="button"
      className="guide-help-button"
      onClick={() => openTourWhenReady(startGuide, tourForPath(pathname, { applicationsLocked })?.id || WELCOME_TOUR_ID, undefined, GUIDE_READY_CLICK_MS)}
      title="Aide : lancer le guide"
      aria-label="Aide : lancer le guide de cette page"
    >
      ?
    </button>
  )
}

const Header = () => {
  const syncStatus = useSyncStatus((state) => state.status)
  const guestUser = useCVStore((state) => state.guestUser)
  const userName = guestUser?.name || 'Invité'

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

        <Link to="/recrutement" className="recruit-btn"><Users size={16} aria-hidden="true" /> Recruter</Link>

        <GuideHelpButton />

        <NotificationBell />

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
// Lignes de la feuille animée : largeur et moment où chacune s'écrit.
const LOADER_LINES = [
  { w: '52%', d: '.12s', title: true }, { w: '92%', d: '.26s' }, { w: '80%', d: '.4s' },
  { w: '46%', d: '.54s', title: true }, { w: '88%', d: '.68s' }, { w: '70%', d: '.82s' }
]

// Animation de chargement : une feuille de CV s'écrit au crayon, puis la page tourne.
const CvLoader = ({ label }) => {
  const text = label.replace(/…$/, '')
  return (
    <div className="cv-loader">
      <div className="cv-loader-stage" aria-hidden="true">
        <div className="cv-loader-stack" />
        <div className="cv-loader-stack" />
        <div className="cv-loader-sheet">
          <div className="cv-loader-head"><span className="cv-loader-photo" /><span className="cv-loader-name" /></div>
          {LOADER_LINES.map((line) => (
            <div key={line.d} className={`cv-loader-line${line.title ? ' is-title' : ''}`} style={{ '--w': line.w, '--d': line.d }} />
          ))}
        </div>
        <svg className="cv-loader-pen" viewBox="0 0 34 34">
          <g transform="rotate(45 17 17)">
            <rect x="13" y="1" width="8" height="22" rx="1.5" fill="#FFE14D" stroke="#0B1320" strokeWidth="2" />
            <rect x="13" y="1" width="8" height="5" rx="1.5" fill="#F28B82" stroke="#0B1320" strokeWidth="2" />
            <path d="M13 23 L17 31 L21 23 Z" fill="#F6E7C8" stroke="#0B1320" strokeWidth="2" strokeLinejoin="round" />
            <path d="M15.6 28.2 L17 31 L18.4 28.2 Z" fill="#0B1320" />
          </g>
        </svg>
      </div>
      <p className="cv-loader-label">{text}<span className="cv-loader-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span></p>
    </div>
  )
}

export const LoadingGate = ({ label = 'Chargement…' }) => {
  const [isSlow, setIsSlow] = React.useState(false)
  const [isOffline, setIsOffline] = React.useState(!navigator.onLine)
  React.useEffect(() => {
    const timer = window.setTimeout(() => setIsSlow(true), SLOW_LOADING_MS)
    const lost = () => setIsOffline(true)
    // Internet revient : la page repart sans qu'on touche à rien.
    const back = () => window.location.reload()
    window.addEventListener('offline', lost)
    window.addEventListener('online', back)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('offline', lost)
      window.removeEventListener('online', back)
    }
  }, [])
  if (isOffline) {
    return (
      <ConnectionTrouble title="Pas de connexion internet" onRetry={() => window.location.reload()}>
        Vérifiez le Wi-Fi ou les données mobiles. La page repart toute seule dès que la connexion revient.
      </ConnectionTrouble>
    )
  }
  if (!isSlow) return <div style={gateStyle} role="status" aria-label={label}><CvLoader label={label} /></div>
  return (
    <ConnectionTrouble title="La connexion n’aboutit pas" onRetry={() => window.location.reload()}>
      Le service de connexion n’a pas encore répondu. Vérifiez votre connexion internet, puis rechargez la page.
    </ConnectionTrouble>
  )
}

// Pages réservées aux utilisateurs connectés, affichées une fois leurs données chargées.
const RequireAccount = ({ children }) => {
  const { isLoaded, isSignedIn } = useAuth()
  const location = useLocation()
  const { hydrated, status, error, retry } = useSyncStatus()

  if (!isLoaded) return <LoadingGate />
  if (!isSignedIn) return <Navigate to="/connexion" replace state={{ from: location.pathname + location.search }} />
  if (!hydrated && status === 'error') {
    return (
      <ConnectionTrouble title="Vos données n’ont pas pu être chargées" action="Réessayer" onRetry={retry}>{error}</ConnectionTrouble>
    )
  }
  if (!hydrated) return <LoadingGate label="Chargement de vos données…" />
  return children
}

// Guide automatique, réservé aux comptes qui viennent d'être créés : visite complète, puis guide de
// chaque page à la première visite. « Arrêter » le ferme à tout moment. Un guide terminé est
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
        openTourWhenReady(startGuide, WELCOME_TOUR_ID, { user })
        return
      }
      const pageTour = tourForPath(location.pathname, { applicationsLocked })
      if (pageTour && !hasSeenTour(user, pageTour.id)) {
        openTourWhenReady(startGuide, pageTour.id, { user })
      }
    }, 400)
    return () => window.clearTimeout(timer)
  }, [isLoaded, isSignedIn, user, hydrated, tourId, location.pathname, applicationsLocked, startGuide])

  return null
}

// Chaque nouvelle page s'ouvre en haut, sauf si l'adresse vise une ancre (#…).
const ScrollToTop = () => {
  const { pathname, hash } = useLocation()
  React.useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

const AppContent = () => {
  const location = useLocation()
  // Les étapes Clerk (retour Google, vérifications…) sont des sous-chemins : /connexion/…, /inscription/…
  const isAuthPage = /^\/(connexion|inscription|login)(\/|$)/.test(location.pathname)
  // L'espace recrutement a son propre en-tête et sa propre barre du bas.
  const isRecruitPage = /^\/recrutement(\/|$)/.test(location.pathname)
  const protect = (element) => <RequireAccount>{element}</RequireAccount>

  return (
    <div className={isAuthPage ? undefined : 'app-shell'} style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <ScrollToTop />
      {!isAuthPage && !isRecruitPage && <Header />}
      {!isAuthPage && !isRecruitPage && <MobileTabBar />}
      {!isAuthPage && <GuideAutoStart />}
      {!isAuthPage && <Guide />}
      {!isAuthPage && <NotificationAsk />}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/accueil" element={<HomeRedirect />} />
          <Route path="/modeles" element={protect(<Templates />)} />
          <Route path="/candidatures" element={protect(<Applications />)} />
          <Route path="/mes-cv" element={protect(<MyCvs />)} />
          <Route path="/recrutement/*" element={protect(<Recrutement help={<GuideHelpButton />} />)} />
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
      </main>
    </div>
  )
}

// Le routeur (BrowserRouter) est fourni par main.jsx, autour de Clerk.
export default function App() {
  return <AppContent />
}
