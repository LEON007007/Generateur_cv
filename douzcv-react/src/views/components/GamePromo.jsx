import React, { useEffect, useRef, useState } from 'react'
import { Play, X } from 'lucide-react'
import '../styles/game-promo.css'

/**
 * Bouton « JOUER » (page Modèles) : une flèche animée le désigne ; au clic, Léon Atangana apparaît,
 * un peu tremblant, avec une bulle de dialogue. À chaque ouverture, un message différent (5 au total).
 * « C'est parti ! » lance le jeu « Licencié par SMS ».
 */
const MESSAGES = [
  'Moi, c’est Léon Atangana. Ce matin, mon RH m’a viré… par SMS ! Tu viens m’aider à lui dire deux mots en face ?',
  'Huit ans de maison, et licencié par texto ?! Léon Atangana ne se laisse pas faire. Prends tes carnets, on y va !',
  'Le stagiaire, la comptable, le vigile… Monsieur RH a envoyé tout le monde contre moi. Tu me couvres, partenaire ?',
  'Ton CV peut attendre cinq minutes ! Viens défouler Léon Atangana à coups de carnets et de stylos.',
  'Monsieur RH est dans son bureau et il croit qu’il a gagné. Allons lui montrer qui est Léon Atangana !'
]
const STORAGE_KEY = 'douzcv:jeu:message'
const GAME_URL = '/jeu/'

// Message suivant (différent du précédent), mémorisé dans le navigateur.
function nextMessageIndex() {
  let index = 0
  try {
    const last = Number(window.localStorage.getItem(STORAGE_KEY))
    index = Number.isInteger(last) && last >= 0 ? (last + 1) % MESSAGES.length : 0
    window.localStorage.setItem(STORAGE_KEY, String(index))
  } catch { /* stockage indisponible : premier message */ }
  return index
}

function GameDialog({ messageIndex, onClose }) {
  const text = MESSAGES[messageIndex]
  const [typed, setTyped] = useState(0)
  const playRef = useRef(null)

  // Texte qui s'écrit lettre par lettre.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setTyped(text.length); return undefined }
    setTyped(0)
    const timer = window.setInterval(() => setTyped((count) => {
      if (count >= text.length) { window.clearInterval(timer); return count }
      return count + 1
    }), 24)
    return () => window.clearInterval(timer)
  }, [text])

  useEffect(() => {
    playRef.current?.focus({ preventScroll: true })
    const onKey = (event) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const previous = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.documentElement.style.overflow = previous }
  }, [onClose])

  const done = typed >= text.length
  return (
    <div className="game-dialog-layer" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="game-dialog" role="dialog" aria-modal="true" aria-labelledby="game-dialog-name" aria-describedby="game-dialog-text">
        <img className="game-dialog-avatar" src="/guide/leon-jouer.png" alt="" />
        <div className="game-dialog-bubble">
          <button type="button" className="game-dialog-close" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
          <p className="game-dialog-name" id="game-dialog-name">Léon Atangana</p>
          <p className="game-dialog-text" id="game-dialog-text" onClick={() => setTyped(text.length)}>
            <span className="sr-only">{text}</span>
            <span aria-hidden="true">{text.slice(0, typed)}<span className="game-dialog-rest">{text.slice(typed)}</span></span>
          </p>
          <div className={`game-dialog-actions${done ? ' is-ready' : ''}`}>
            <a ref={playRef} className="game-dialog-play" href={GAME_URL}>
              <Play size={18} fill="currentColor" aria-hidden="true" /> C’est parti !
            </a>
            <button type="button" className="game-dialog-later" onClick={onClose}>Plus tard</button>
          </div>
          <p className="game-dialog-count" aria-hidden="true">{messageIndex + 1} / {MESSAGES.length}</p>
        </div>
      </div>
    </div>
  )
}

export default function GamePromo() {
  const [messageIndex, setMessageIndex] = useState(null)
  return (
    <>
      <div className="game-promo">
        <span className="game-promo-arrow" aria-hidden="true">
          <span className="game-promo-label">Une pause ?</span>
          <svg viewBox="0 0 64 24" width="56" height="22"><path d="M2 12h50M40 2l14 10-14 10" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <button type="button" className="game-promo-button" onClick={() => setMessageIndex(nextMessageIndex())} aria-label="Jouer au jeu Licencié par SMS">
          <Play size={16} fill="currentColor" aria-hidden="true" />
          <span>JOUER</span>
        </button>
      </div>
      {messageIndex !== null && <GameDialog messageIndex={messageIndex} onClose={() => setMessageIndex(null)} />}
    </>
  )
}
