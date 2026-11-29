import React from 'react'
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircleQuestion, faUser, faArrowLeft } from '@fortawesome/free-solid-svg-icons'
import { useCVStore } from './store'

import Templates from './pages/Templates'
import Editor from './pages/Editor'
import Export from './pages/Export'
import Login from './pages/Login'

const Navigation = () => {
  const location = useLocation()
  const selectedTemplate = useCVStore((state) => state.selectedTemplate)
  const isActive = (path) => location.pathname === path

  return (
    <nav className="header-nav flex items-center gap-1 sm:gap-2">
      {/* 1. Bouton Retour à la Page d'accueil HTML/CSS/JS */}
      <a 
        href="/page_accueil/index.html"
        className="header-nav-link text-xs sm:text-sm font-semibold flex items-center gap-1.5 px-2.5 py-1.5 rounded-full transition-colors"
        style={{ color: 'var(--color-text-main)' }}
        title="Retourner à la page d'accueil"
      >
        <FontAwesomeIcon icon={faArrowLeft} style={{ color: 'var(--color-coral)', fontSize: '12px' }} />
        <span>Accueil</span>
      </a>

      {/* 2. Modèles */}
      <Link 
        to="/modeles"
        className="header-nav-link text-xs sm:text-sm font-semibold px-2.5 py-1.5 rounded-full transition-colors"
        style={{ 
          color: (isActive('/') || isActive('/modeles') || isActive('/templates')) ? 'var(--color-coral)' : 'var(--color-text-main)',
          borderBottom: (isActive('/') || isActive('/modeles') || isActive('/templates')) ? '2px solid var(--color-coral)' : '2px solid transparent'
        }}
      >
        Modèles
      </Link>

      {/* 3. Éditeur (appears when a template is selected) */}
      {selectedTemplate && (
        <Link 
          to="/editeur" 
          className="header-nav-link text-xs sm:text-sm font-semibold px-2.5 py-1.5 rounded-full transition-colors"
          style={{ 
            color: isActive('/editeur') ? 'var(--color-coral)' : 'var(--color-text-main)',
            borderBottom: isActive('/editeur') ? '2px solid var(--color-coral)' : '2px solid transparent'
          }}
        >
          Éditeur
        </Link>
      )}
    </nav>
  )
}

const Header = () => {
  const guestUser = useCVStore((state) => state.guestUser)
  const userName = guestUser?.name || 'Invité'

  return (
    <header className="app-header sticky top-0 z-30 backdrop-blur-md bg-white/90 border-b border-slate-200/80 px-3 sm:px-6 py-2.5 flex items-center justify-between">
      <div className="header-left flex items-center gap-2 sm:gap-6">
        {/* Logo links back to HTML/CSS/JS Landing page */}
        <a href="/page_accueil/index.html" className="header-logo text-xl sm:text-2xl font-black tracking-tight" title="Retourner à l'accueil">
          douz<span style={{ color: 'var(--color-coral)' }}>Cv</span>
        </a>
        <Navigation />
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <button 
          title="Aide"
          aria-label="Aide"
          className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
        >
          <FontAwesomeIcon icon={faCircleQuestion} className="text-base sm:text-lg" />
        </button>

        {/* User Guest Account Badge with Name */}
        <Link 
          to="/connexion"
          className="user-account-badge flex items-center gap-2 py-1 pl-1 pr-3 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs sm:text-sm font-bold text-slate-800 transition-all"
          title="Gérer mon profil / Session Invité"
        >
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[var(--color-coral)] text-white flex items-center justify-center overflow-hidden shrink-0 text-xs">
            {guestUser?.avatar ? (
              <img src={guestUser.avatar} alt={userName} className="w-full h-full object-cover" />
            ) : (
              <FontAwesomeIcon icon={faUser} />
            )}
          </div>
          <span className="max-w-[80px] sm:max-w-[120px] truncate hidden xs:inline">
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
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {!isAuthPage && <Header />}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/accueil" element={<HomeRedirect />} />
          <Route path="/modeles" element={<Templates />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/editeur" element={<Editor />} />
          <Route path="/exporter" element={<Export />} />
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
