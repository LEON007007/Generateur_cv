import React, { useState } from 'react'
import { number } from './shared'

const SIZE = 240
const C = SIZE / 2
const OUTER = 100
const INNER = 60
const POP = 9
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 })

const point = (radius, angle) => [C + radius * Math.cos(angle), C + radius * Math.sin(angle)]

// Part d'anneau entre deux angles (radians, 0 = haut).
function sector(start, end) {
  const a0 = start - Math.PI / 2
  const a1 = Math.min(end, start + Math.PI * 2 - 1e-4) - Math.PI / 2
  const large = a1 - a0 > Math.PI ? 1 : 0
  const [x0, y0] = point(OUTER, a0)
  const [x1, y1] = point(OUTER, a1)
  const [x2, y2] = point(INNER, a1)
  const [x3, y3] = point(INNER, a0)
  return `M${x0} ${y0}A${OUTER} ${OUTER} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${INNER} ${INNER} 0 ${large} 0 ${x3} ${y3}Z`
}

/**
 * Anneau de répartition : [{ id, label, value, color }] dans un ordre fixe (la couleur suit l'élément).
 * Survol ou focus d'une part (ou de sa ligne de légende) : la part sort de l'anneau et le centre l'explique.
 */
export default function Donut({ items, total: totalLabel, empty = 'Aucune donnée.' }) {
  const [active, setActive] = useState(null)
  const total = items.reduce((sum, item) => sum + item.value, 0)
  let angle = 0
  const slices = items.map((item) => {
    const start = angle
    angle += total ? (item.value / total) * Math.PI * 2 : 0
    return { ...item, start, end: angle, share: total ? item.value / total : 0 }
  })
  const current = slices.find((slice) => slice.id === active)
  const hover = (id) => ({ onMouseEnter: () => setActive(id), onMouseLeave: () => setActive(null), onFocus: () => setActive(id), onBlur: () => setActive(null) })

  return (
    <div className="adm-donut">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="adm-donut-svg" role="img" aria-label={`${totalLabel} : ${slices.map((s) => `${s.label} ${s.value}`).join(', ')}`}>
        {!total && <circle cx={C} cy={C} r={(OUTER + INNER) / 2} fill="none" stroke="#E4E1D6" strokeWidth={OUTER - INNER} />}
        {slices.filter((slice) => slice.value > 0).map((slice) => {
          const mid = (slice.start + slice.end) / 2 - Math.PI / 2
          const isActive = slice.id === active
          const [lx, ly] = point((OUTER + INNER) / 2, mid)
          return (
            <g
              key={slice.id}
              className={`adm-donut-slice${isActive ? ' is-active' : ''}${active && !isActive ? ' is-dim' : ''}`}
              style={{ transform: isActive ? `translate(${Math.cos(mid) * POP}px, ${Math.sin(mid) * POP}px)` : undefined }}
              tabIndex={0}
              aria-label={`${slice.label} : ${number.format(slice.value)} (${percent.format(slice.share)})`}
              {...hover(slice.id)}
            >
              <path d={sector(slice.start, slice.end)} fill={slice.color} />
              {slice.share >= 0.07 && <text x={lx} y={ly} className="adm-donut-pct">{percent.format(slice.share)}</text>}
            </g>
          )
        })}
        <g className="adm-donut-center" aria-hidden="true">
          <text x={C} y={C - 4} className="adm-donut-value">{number.format(current ? current.value : total)}</text>
          <text x={C} y={C + 20} className="adm-donut-label">{current ? percent.format(current.share) : totalLabel}</text>
        </g>
      </svg>

      <ul className="adm-donut-legend">
        {slices.map((slice) => (
          <li key={slice.id} className={slice.id === active ? 'is-active' : ''} {...hover(slice.id)}>
            <i style={{ background: slice.color }} aria-hidden="true" />
            <span>{slice.label}</span>
            <strong>{number.format(slice.value)}</strong>
            <small>{total ? percent.format(slice.share) : '—'}</small>
          </li>
        ))}
      </ul>
      {!total && <p className="adm-muted adm-empty-line">{empty}</p>}
    </div>
  )
}
