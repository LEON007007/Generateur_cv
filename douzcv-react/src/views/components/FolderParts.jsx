import React from 'react'

/** Ce qu'on devine dessous : la fin d'une lettre signée. */
export const LetterBehind = () => (
  <svg className="paper-letter" viewBox="0 0 318 450" fill="none" aria-hidden="true">
    <path d="M34 302h250M34 312h238M34 322h246M34 332h180M34 350h244M34 360h250M34 370h120" stroke="#B9BEC8" strokeWidth="3" strokeLinecap="round" />
    <path d="M212 408c8-20 14-22 12-11s-9 17 2 12 9-13 14-11-6 12 1 11 8-14 13-12-5 13 2 11 9-10 13-8-2 8 4 7 12-6 21-9M218 414c22-5 44-6 70-4" stroke="#1D3E8A" strokeWidth="1.7" strokeLinecap="round" />
    <text x="254" y="427" textAnchor="middle" fill="#3B4657" fontSize="8">Leon Atangana</text>
  </svg>
)

const WIRE = 'M12.4 55V14.1A11.4 11.4 0 0 1 35.2 14.1V84A14.2 14.2 0 0 1 6.8 84V68'
/** Grand trombone à la couleur du modèle : il tient les feuilles contre la chemise. */
export const PaperClip = () => (
  <svg className="paper-clip" viewBox="0 0 42 110" fill="none" strokeLinecap="round" aria-hidden="true">
    <path d="M12.4 54V75a5 5 0 0 0 15 0V72" stroke="rgba(11,19,32,.1)" strokeWidth="6.8" />
    <path d={WIRE} stroke="rgba(11,19,32,.3)" strokeWidth="6.4" transform="translate(2 3)" />
    <path className="paper-clip-edge" d={WIRE} strokeWidth="5.4" />
    <path className="paper-clip-wire" d={WIRE} strokeWidth="3.7" transform="translate(-.3 -.3)" />
    <path className="paper-clip-shine" d={WIRE} strokeWidth="1.4" transform="translate(-.8 -.6)" />
  </svg>
)

const NOTCHES = Array.from({ length: 40 }, (_, index) => {
  const radius = index % 2 ? 36.5 : 32.5
  return `${(38 + radius * Math.cos((index * Math.PI) / 20)).toFixed(1)},${(38 + radius * Math.sin((index * Math.PI) / 20)).toFixed(1)}`
}).join(' ')
/** Sceau vert « ATS » : il tombe sur la chemise quand la fiche arrive à l'écran. */
export const AtsSeal = () => (
  <span className="ats-seal">
    <svg viewBox="0 0 76 76" role="img" aria-label="Compatible ATS">
      <defs>
        <radialGradient id="ats-seal-face" cx=".34" cy=".26" r=".95"><stop offset="0" stopColor="#6EE79A" /><stop offset=".42" stopColor="#1FA653" /><stop offset="1" stopColor="#0C6B31" /></radialGradient>
        <linearGradient id="ats-seal-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0C6B31" /><stop offset="1" stopColor="#7DEBA5" /></linearGradient>
      </defs>
      <polygon points={NOTCHES} fill="url(#ats-seal-face)" />
      <circle cx="38" cy="38" r="27" fill="#138743" stroke="url(#ats-seal-rim)" strokeWidth="2.4" />
      <path className="ats-seal-check" d="M28.6 29l6.2 6 12.8-14" fill="none" stroke="#fff" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
      <text x="38.4" y="55.4" textAnchor="middle" fill="#fff" fontSize="15.5" fontWeight="800" letterSpacing=".5" translate="no">ATS</text>
    </svg>
    <span className="ats-seal-shine" aria-hidden="true" />
  </span>
)
