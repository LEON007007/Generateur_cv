import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faArrowRight } from '@fortawesome/free-solid-svg-icons'
import { useCVStore } from '../store'

export default function Login() {
  const navigate = useNavigate()
  const guestUser = useCVStore((state) => state.guestUser)
  const setGuestUser = useCVStore((state) => state.setGuestUser)

  const [name, setName] = useState(guestUser?.name || '')

  const handleSubmit = (e) => {
    e.preventDefault()
    const activeName = name.trim()

    setGuestUser({
      name: activeName,
      title: '',
      email: '',
      avatar: ''
    })

    // Persist in localStorage
    localStorage.setItem('douzcv_guest_name', activeName)
    localStorage.setItem('douzcv_guest_title', '')

    // Redirect to templates gallery
    navigate('/modeles')
  }

  return (
    <div className="login-standalone-page">
      {/* Logo : retour à la page d'accueil (page statique, hors routeur) */}
      <header className="login-topbar">
        <a href="/page_accueil/index.html" className="nav-pill nav-pill-logo" title="Retourner à l'accueil">
          <span className="logo-dot" aria-hidden="true">d</span>
          <span className="header-logo">douz<span>Cv</span></span>
        </a>
      </header>

      <main className="login-desk">
        {/* Polaroïd */}
        <figure className="login-polaroid">
          <span className="tape" aria-hidden="true"></span>
          <img src="/images/login-bg.jpg" alt="" />
          <figcaption>Ton parcours mérite un CV à la hauteur.</figcaption>
        </figure>

        {/* Bloc-notes avec le formulaire */}
        <section className="notepad" aria-labelledby="login-title">
          <div className="notepad-rings" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span>
            <span></span><span></span><span></span><span></span>
          </div>
          <div className="notepad-body">
            <div className="notepad-head">
              <p className="hand" style={{ fontSize: '30px', fontWeight: 700 }}>Pour commencer :</p>
              <span className="status-pill">
                <span className="dot-green" aria-hidden="true"></span>
                SANS COMPTE
              </span>
            </div>
            <h1 id="login-title" className="login-main-title">Bienvenue.</h1>
            <p className="login-main-subtitle">Dis-nous juste ton nom, on s'occupe du reste.</p>

            <form onSubmit={handleSubmit} className="login-form-fields">
              <div>
                <label htmlFor="user-name-input" className="login-input-label">
                  ton nom complet
                </label>
                <input
                  id="user-name-input"
                  type="text"
                  placeholder="Ex : Leon Atangana"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="login-input"
                  autoComplete="name"
                  autoFocus
                  required
                />
              </div>

              <button type="submit" className="login-submit-btn">
                <span>Choisir mon modèle</span>
                <span className="login-submit-icon" aria-hidden="true">
                  <FontAwesomeIcon icon={faArrowRight} style={{ fontSize: '14px' }} />
                </span>
              </button>

              <p className="login-security-note">
                tes données restent dans ton navigateur, rien n'est envoyé.
              </p>
            </form>
          </div>
        </section>
      </main>
    </div>
  )
}
