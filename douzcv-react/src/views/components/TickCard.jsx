import React from 'react'
import { guideSounds } from '../../models/guideSounds'

/**
 * Case à cocher en grand : la coche se dessine et un petit son confirme (coupé si le son du guide l'est).
 * `stamp` : pour un accord, un tampon avec ce texte se pose sur la carte.
 */
export default function TickCard({ title, icon: Icon, stamp, checked, onChange, required, children }) {
  const change = (event) => {
    if (event.target.checked) guideSounds.check(Boolean(stamp))
    else guideSounds.uncheck()
    onChange(event)
  }
  return (
    <label className={`tick-card${stamp ? ' has-stamp' : ''}`}>
      <input type="checkbox" checked={checked} onChange={change} required={required} />
      <span className="tick-box" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M5 12.6l4.7 4.7L19.2 7.4" pathLength="1" /></svg>
      </span>
      <span className="tick-text">
        <strong>{Icon && <Icon size={19} aria-hidden="true" />}{title}</strong>
        <span>{children}</span>
      </span>
      {stamp && <span className="tick-stamp" aria-hidden="true"><span>À cocher</span><b>{stamp}</b></span>}
    </label>
  )
}
