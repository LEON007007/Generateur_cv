import React, { useEffect, useRef, useState } from 'react'
import { openStage } from '../../models/confettiStage'
import { isGuideSoundMuted } from '../../models/guideSounds'
import { useGuide } from '../../models/guideStore'
import '../styles/welcome-party.css'

// Le guide arrive quand le « ouééé » des enfants est fini.
const GUIDE_DELAY_MS = 3600
// Enregistrer le compte redessine toute l'application : pas pendant l'explosion.
const SAVE_DELAY_MS = 2400

// App.jsx importe ce fichier pendant l'écran de chargement : les papiers et le son sont prêts avant l'invitation.
const SOUND = '/guide/youpi.mp4'
const sound = new Audio(SOUND)
fetch(SOUND) // gardé en mémoire : l'iPhone ne précharge pas un son tout seul
  .then((response) => (response.ok ? response.blob() : Promise.reject()))
  .then((blob) => { if (sound.paused) sound.src = URL.createObjectURL(blob) })
  .catch(() => {})
let stage = openStage()

function Cannon({ side }) {
  return (
    <svg className={`party-cannon is-${side}`} viewBox="-10 -14 150 168" aria-hidden="true">
      <defs>
        <linearGradient id={`party-barrel-${side}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8FA3C4" /><stop offset=".42" stopColor="#33466A" /><stop offset="1" stopColor="#0B1320" />
        </linearGradient>
      </defs>
      <g transform="rotate(-62 46 112)">
        <g className="party-barrel">
          <circle cx="13" cy="112" r="7" fill="#E9B93A" />
          <path d="M24 90Q14 112 24 134L122 131V93Z" fill={`url(#party-barrel-${side})`} />
          <path d="M40 88.8h9v46h-9zM84 91h8v42h-8zM117 86q8 26 0 52h10q8-26 0-52z" fill="#E9B93A" />
          <ellipse cx="127" cy="112" rx="8" ry="25" fill="#0B1320" />
          <path d="M30 97Q60 94 114 96v5Q60 99 29 103z" fill="#fff" opacity=".45" />
        </g>
      </g>
      <ellipse cx="50" cy="147" rx="42" ry="6" fill="#0B1320" opacity=".18" />
      <circle cx="46" cy="118" r="25" fill="none" stroke="#A8662F" strokeWidth="7" />
      <circle cx="46" cy="118" r="28.5" fill="none" stroke="#0B1320" strokeOpacity=".28" strokeWidth="2" />
      {[0, 60, 120, 180, 240, 300].map((turn) => <path key={turn} d="M46 118V95" transform={`rotate(${turn} 46 118)`} stroke="#A8662F" strokeWidth="5" />)}
      <circle cx="46" cy="118" r="8" fill="#E9B93A" stroke="#0B1320" strokeOpacity=".35" strokeWidth="1.5" />
    </svg>
  )
}

/** Fête du nouvel inscrit : il lance lui-même les deux canons (ce toucher autorise aussi le son), puis le guide s'ouvre sous la pluie. */
export default function WelcomeParty({ onFire, onGuide, onEnd }) {
  const [phase, setPhase] = useState('waiting')
  const isGuideOpen = useGuide((state) => Boolean(state.tourId))
  const layerRef = useRef(null)
  const partyRef = useRef(null)

  useEffect(() => {
    stage ??= openStage()
    stage.onEmpty = onEnd
    stage.canvas.className = 'party-canvas'
    stage.canvas.setAttribute('aria-hidden', 'true')
    layerRef.current.append(stage.canvas)
    layerRef.current.focus()
    return () => {
      if (!partyRef.current) return
      sound.pause()
      partyRef.current.timers.forEach(window.clearTimeout)
      stage.close()
      stage = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Le guide est là : les papiers passent sur son voile mais derrière Léon ; la pluie s'arrête dès qu'on continue.
  useEffect(() => {
    if (!isGuideOpen || !partyRef.current) return undefined
    const { canvas, dry } = stage
    document.querySelector('.guide-layer')?.append(canvas)
    window.addEventListener('click', dry)
    window.addEventListener('keydown', dry)
    return () => {
      window.removeEventListener('click', dry)
      window.removeEventListener('keydown', dry)
      if (!canvas.isConnected) onEnd() // le guide fermé a emporté le canvas avec lui
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGuideOpen])

  const fire = () => {
    if (partyRef.current) return
    if (!isGuideSoundMuted()) sound.play().catch(() => {}) // son refusé : la fête continue en silence
    stage.start()
    const shoot = (direction) => {
      const mouth = { x: 82, y: window.innerHeight - 118 }
      stage.fire(direction > 0 ? mouth.x : window.innerWidth - mouth.x, mouth.y, direction)
    }
    partyRef.current = {
      timers: [window.setTimeout(shoot, 60, 1), window.setTimeout(shoot, 210, -1), window.setTimeout(onFire, SAVE_DELAY_MS), window.setTimeout(onGuide, GUIDE_DELAY_MS)]
    }
    setPhase('firing')
  }

  return (
    <div ref={layerRef} className={`party-layer is-${isGuideOpen ? 'over' : phase}`} role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby="party-title">
      <Cannon side="left" />
      <Cannon side="right" />
      {phase === 'waiting' && (
        <div className="party-invite">
          <h2 id="party-title">Ton compte est prêt !</h2>
          <p>On fête ça ensemble ?</p>
          <button type="button" className="relief relief--yellow" onClick={fire}>Lance les confettis !</button>
        </div>
      )}
    </div>
  )
}
