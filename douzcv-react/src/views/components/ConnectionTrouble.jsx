import React from 'react'
import { RefreshCw } from 'lucide-react'
import '../styles/loading.css'

/** Problème de connexion en plein écran : le CV est débranché, on dit quoi faire et on propose de recommencer. */
export default function ConnectionTrouble({ title, action = 'Recharger la page', onRetry, children }) {
  return (
    <div className="trouble" role="alert">
      <svg className="trouble-art" viewBox="0 0 320 132" aria-hidden="true">
        <g className="trouble-plug">
          <path className="trouble-wire" d="M66 84c18 26 34-18 56-12" />
          <rect x="16" y="14" width="66" height="90" rx="6" fill="#FFFDF8" stroke="#0B1320" strokeWidth="3" transform="rotate(-5 49 59)" />
          <g transform="rotate(-5 49 59)">
            <circle cx="33" cy="33" r="7" fill="#0B1320" />
            <rect x="45" y="27" width="27" height="6" rx="3" fill="#0B1320" />
            <rect x="45" y="37" width="18" height="4" rx="2" fill="#0B1320" opacity=".3" />
            <rect x="26" y="52" width="24" height="6" rx="3" fill="#FFE14D" />
            <path d="M26 66h46M26 75h40M26 84h44" stroke="#0B1320" strokeOpacity=".3" strokeWidth="4" strokeLinecap="round" />
          </g>
          <path d="M148 65h13M148 79h13" stroke="#0B1320" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M122 58h16a10 10 0 0 1 10 10v8a10 10 0 0 1-10 10h-16z" fill="#FFE14D" stroke="#0B1320" strokeWidth="3" strokeLinejoin="round" />
        </g>
        <path className="trouble-spark" d="M176 38l-3 13M188 42l-8 10M164 42l4 9" />
        <path d="M207 58h-13a8 8 0 0 0-8 8v12a8 8 0 0 0 8 8h13z" fill="#0B1320" />
        <path className="trouble-wire" d="M207 72c16 0 18 10 34 8" />
        <path d="M250 98a21 21 0 0 1-3-41.8 27 27 0 0 1 51-4A23 23 0 0 1 294 98z" fill="#fff" stroke="#0B1320" strokeWidth="3" strokeLinejoin="round" />
        <path d="M262 76l16 0" stroke="#0B1320" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <h1>{title}</h1>
      <p>{children}</p>
      <button type="button" className="app-btn app-btn--yellow" onClick={onRetry}><RefreshCw size={17} aria-hidden="true" /> {action}</button>
      <p className="trouble-safe">Vos CV enregistrés ne sont pas touchés.</p>
    </div>
  )
}
