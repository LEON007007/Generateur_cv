import React from 'react'

// Logo douzCv « Le tampon » : icône + mot-symbole (texte HTML pour garder la police Anton).
export function BrandStamp({ size = 40, tile = '#0B1320' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="brand-stamp">
      <rect width="64" height="64" rx="15" fill={tile} />
      <g transform="rotate(-10 32 32)">
        <circle cx="32" cy="32" r="22" fill="none" stroke="#FFE14D" strokeWidth="3.4" />
        <circle cx="32" cy="32" r="17.5" fill="none" stroke="#FFE14D" strokeWidth="1.3" strokeDasharray="2.4 2.4" />
        <path d="M25 21h7.5c6.4 0 11 4.6 11 11s-4.6 11-11 11H25Z" fill="#FFE14D" />
        <path d="M30 26.5h2.5c3.2 0 5.5 2.4 5.5 5.5s-2.3 5.5-5.5 5.5H30Z" fill={tile} />
      </g>
    </svg>
  )
}

export default function BrandLogo({ size = 40, variant = 'light' }) {
  return (
    <span className={`brand-logo brand-logo--${variant}`} style={{ '--brand-size': `${size}px` }}>
      <BrandStamp size={size} />
      <span className="brand-wordmark" aria-hidden="true">DOUZ<span className="brand-wordmark-cv">CV</span></span>
    </span>
  )
}
