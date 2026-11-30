import React from 'react'
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom'
import { HelpCircle, User, ArrowLeft, LayoutGrid, PencilLine, FileText, BriefcaseBusiness, Lock } from 'lucide-react'
import { useCVStore } from '../models/cvStore'
import { getCvCompleteness } from '../controllers/cvCompletenessController'
import './styles/mobile-navigation.css'
import BrandLogo from './components/BrandLogo'

import Templates from './pages/Templates'
import Editor from './pages/Editor'
import Export from './pages/Export'
import CoverLetter from './pages/CoverLetter'
import Login from './pages/Login'
import Applications from './pages/Applications'
import Tracking from './pages/Tracking'

const Navigation = () => {
  const location = useLocation()
  const selectedTemplate = useCVStore((state) => state.selectedTemplate)
  const isApplicationsLocked = useCVStore((state) => !state.applicationCv || !getCvCompleteness(state).complete)
  const isActive = (path) => location.pathname === path

  return (
    <nav className="header-nav">
      {/* 1. Bouton Retour à la Page d'accueil HTML/CSS/JS */}
      <a 
        href="/page_accueil/index.html"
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
        to="/candidatures"
        className={`header-nav-link${isActive('/candidatures') ? ' is-active' : ''}`}
        aria-current={isActive('/candidatures') ? 'page' : undefined}
      >
        {isApplicationsLocked && <Lock size={13} aria-hidden="true" className="header-nav-lock" />}
        Mes candidatures
        {isApplicationsLocked && <span className="sr-only"> (verrouillé)</span>}
      </Link>
      <Link
        to="/suivi"
        className={`header-nav-link${isActive('/suivi') ? ' is-active' : ''}`}
        aria-current={isActive('/suivi') ? 'page' : undefined}
      >
        Suivi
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
  { to: '/candidatures', label: 'Candidatures', icon: BriefcaseBusiness, paths: ['/candidatures', '/suivi'], lockable: true }
]

const MobileTabBar = () => {
  const location = useLocation()
  const isApplicationsLocked = useCVStore((state) => !state.applicationCv || !getCvCompleteness(state).complete)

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

const Header = () => {
  const guestUser = useCVStore((state) => state.guestUser)
  const userName = guestUser?.name || 'Invité'

  return (
    <header className="app-header">
      <div className="header-left">
        {/* Logo links back to HTML/CSS/JS Landing page */}
        <a href="/page_accueil/index.html" className="header-logo" title="Retourner à l'accueil" aria-label="douzCv, accueil">
          <BrandLogo size={38} />
        </a>
        <Navigation />
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          title="Aide"
          className="header-help-button"
          style={{ color: 'var(--color-text-main)', padding: '6px', borderRadius: '50%', display: 'flex', alignItems: 'center' }}
        >
          <HelpCircle size={20} />
        </button>

        {/* User Guest Account Badge with Name */}
        <Link 
          to="/connexion"
          className="user-account-badge"
          title="Gérer mon profil / Session Invité"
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
    window.location.replace('/page_accueil/index.html')
  }, [])
  return null
}

const AppContent = () => {
  const location = useLocation()
  const isAuthPage = ['/connexion', '/login'].includes(location.pathname)

  return (
    <div className={isAuthPage ? undefined : 'app-shell'} style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {!isAuthPage && <Header />}
      {!isAuthPage && <MobileTabBar />}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/accueil" element={<HomeRedirect />} />
          <Route path="/modeles" element={<Templates />} />
          <Route path="/candidatures" element={<Applications />} />
          <Route path="/suivi" element={<Tracking />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/editeur" element={<Editor />} />
          <Route path="/exporter" element={<Export />} />
          <Route path="/lettre-motivation" element={<CoverLetter />} />
          <Route path="/connexion" element={<Login />} />
          <Route path="/login" element={<Login />} />
        </Routes>
      </main>
    </div>
  )
}

export default function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  )
}
