import React, { useEffect, useRef, useState } from 'react'
import { Play, X } from 'lucide-react'
import { isGuideSoundMuted } from '../../models/guideSounds'
import '../styles/game-promo.css'

/**
 * Bouton « JOUER » (page Modèles) : une flèche animée le désigne ; au clic, Léon Atangana apparaît,
 * un peu tremblant, avec une bulle de dialogue (un seul message, qui donne envie de jouer).
 * « Je te suis ! » lance le jeu « Licencié par SMS ».
 */
const MESSAGE = 'Huit ans de boulot… et Monsieur RH me licencie par SMS ! Viens m’aider à lui faire ravaler son message. Tu me suis ?'
const GAME_URL = '/jeu/'
const VOICE_URL = '/guide/voix/jouer-leon.mp3' // voix de Léon qui lit le message
const VOICE_RATE = 1.15 // voix légèrement accélérée (même timbre)
const TYPE_SHARE = 0.6 // le texte est entièrement écrit à 60 % de la voix : on peut lire et cliquer tôt

// Voix chargée dès l'affichage du bouton JOUER : elle démarre sans attente au clic.
let voiceElement = null
function getVoice() {
  if (!voiceElement) {
    voiceElement = new Audio(VOICE_URL)
    voiceElement.preload = 'auto'
  }
  return voiceElement
}

function GameDialog({ onClose }) {
  const text = MESSAGE
  const [typed, setTyped] = useState(0)
  const playRef = useRef(null)

  // Léon lit le message (le clic sur JOUER autorise le son) ; le texte s'écrit au rythme de sa voix.
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let timer = 0
    const typeAt = (stepMs) => {
      window.clearInterval(timer)
      timer = window.setInterval(() => setTyped((count) => {
        if (count >= text.length) { window.clearInterval(timer); return count }
        return count + 1
      }), stepMs)
    }
    setTyped(reduced ? text.length : 0)
    const voice = isGuideSoundMuted() ? null : getVoice()
    const paceOnVoice = () => {
      if (!reduced && Number.isFinite(voice.duration)) typeAt(Math.max(20, (voice.duration / VOICE_RATE * 1000 * TYPE_SHARE) / text.length))
    }
    if (voice) {
      voice.currentTime = 0
      voice.playbackRate = VOICE_RATE
      voice.preservesPitch = true
      if (voice.readyState >= 1) paceOnVoice()
      else voice.addEventListener('loadedmetadata', paceOnVoice, { once: true })
      voice.play().catch(() => { if (!reduced) typeAt(24) })
    }
    if (!reduced && !(voice && voice.readyState >= 1)) typeAt(40)
    return () => { window.clearInterval(timer); if (voice) { voice.removeEventListener('loadedmetadata', paceOnVoice); voice.pause() } }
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
              <Play size={18} fill="currentColor" aria-hidden="true" /> Je te suis !
            </a>
            <button type="button" className="game-dialog-later" onClick={onClose}>Plus tard</button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function GamePromo() {
  const [isOpen, setIsOpen] = useState(false)
  // Voix préchargée un peu plus tard : sur une connexion lente, elle ne ralentit pas le guide de bienvenue.
  useEffect(() => {
    const timer = window.setTimeout(() => { if (!isGuideSoundMuted()) getVoice() }, 6000)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <>
      <div className="game-promo">
        <span className="game-promo-arrow" aria-hidden="true">
          <span className="game-promo-label">Une pause ?</span>
          <svg viewBox="0 0 64 24" width="56" height="22"><path d="M2 12h50M40 2l14 10-14 10" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <button type="button" className="game-promo-button" onClick={() => setIsOpen(true)} aria-label="Jouer au jeu Licencié par SMS">
          <Play size={16} fill="currentColor" aria-hidden="true" />
          <span>JOUER</span>
        </button>
      </div>
      {isOpen && <GameDialog onClose={() => setIsOpen(false)} />}
    </>
  )
}
