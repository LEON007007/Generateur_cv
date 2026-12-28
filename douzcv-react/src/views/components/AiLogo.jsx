import React from 'react'

/** Logo de l'IA de douzCv, sur chaque bouton ou message où l'IA travaille : une tête de robot jaune sur le carré noir de la marque, lisible dès 20 px. */
export default function AiLogo({ size = 20 }) {
  return (
    <svg className="ai-logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#0B1320" />
      <g fill="#FFE14D">
        <circle cx="16" cy="5.4" r="2.1" />
        <rect x="15" y="6.5" width="2" height="4.5" />
        <rect x="2.6" y="15" width="2.6" height="6.6" rx="1.3" />
        <rect x="26.8" y="15" width="2.6" height="6.6" rx="1.3" />
        <rect x="6" y="10" width="20" height="16.6" rx="5.6" />
      </g>
      <g fill="#0B1320">
        <circle cx="11.9" cy="16.6" r="2.35" />
        <circle cx="20.1" cy="16.6" r="2.35" />
      </g>
      <path d="M12.2 21.6c1 1.1 2.3 1.6 3.8 1.6s2.8-.5 3.8-1.6" fill="none" stroke="#0B1320" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  )
}
