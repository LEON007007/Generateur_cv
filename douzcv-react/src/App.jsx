import React from 'react'
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faUser, faTableCellsLarge, faPenToSquare, faFileArrowDown } from '@fortawesome/free-solid-svg-icons'
import { useCVStore } from './store'

import Templates from './pages/Templates'
import Editor from './pages/Editor'
import Export from './pages/Export'
import Login from './pages/Login'

const Navigation = () => {
  const location = useLocation()
  const selectedTemplate = useCVStore((state) => state.selectedTemplate)
  const isActive = (...paths) => paths.includes(location.pathname)

  return (
    <nav className="header-nav" aria-label="Navigation de l'application">
      {/* Modèles */}
      <Link
        to="/modeles"
        className={`nav-pill ${isActive('/', '/modeles', '/templates') ? 'is-active' : ''}`}
        aria-current={isActive('/', '/modeles', '/templates') ? 'page' : undefined}
      >
        <FontAwesomeIcon icon={faTableCellsLarge} />
        <span className="hide-sm">Modèles</span>
      </Link>

      {/* Éditeur (visible dès qu'un modèle est choisi) */}
      {selectedTemplate && (
        <Link
          to="/editeur"
          className={`nav-pill ${isActive('/editeur') ? 'is-active' : ''}`}
          aria-current={isActive('/editeur') ? 'page' : undefined}
        >
          <FontAwesomeIcon icon={faPenToSquare} />
          <span className="hide-sm">Éditeur</span>
        </Link>
      )}

      {/* Export (visible dès qu'un modèle est choisi) */}
      {selectedTemplate && (
        <Link
          to="/exporter"
          className={`nav-pill ${isActive('/exporter') ? 'is-active' : ''}`}
          aria-current={isActive('/exporter') ? 'page' : undefined}
        >
          <FontAwesomeIcon icon={faFileArrowDown} />
          <span className="hide-sm">Export</span>
        </Link>
      )}
    </nav>
  )
}

const Header = () => {
  const guestUser = useCVStore((state) => state.guestUser)
  const userName = guestUser?.name || 'Invité'

  return (
    <header className="app-header">
      <div className="header-left">
        {/* Logo : retour à la page d'accueil (page statique, hors routeur) */}
        <a href="/page_accueil/index.html" className="nav-pill nav-pill-logo" title="Retourner à l'accueil">
          <span className="logo-dot" aria-hidden="true">d</span>
          <span className="header-logo hide-sm">douz<span>Cv</span></span>
        </a>
        <Navigation />
      </div>

      <div className="header-right">
        {/* Session invité */}
        <Link
          to="/connexion"
          className="nav-pill nav-pill-dark user-account-badge"
          title="Gérer mon profil / Session invité"
        >
          <span className="logo-dot" aria-hidden="true">
            {guestUser?.avatar ? (
              <img src={guestUser.avatar} alt="" />
            ) : (
              <FontAwesomeIcon icon={faUser} />
            )}
          </span>
          <span className="user-name hide-sm">{userName}</span>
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
