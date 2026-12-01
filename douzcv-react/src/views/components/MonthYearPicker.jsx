import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import '../styles/date-picker.css'

/**
 * Sélecteur de date pour le CV : mois + année (« Janv. 2023 »), année seule (« 2023 ») ou
 * « Présent » pour un poste en cours. Le champ reste modifiable au clavier.
 * Le calendrier s'affiche au-dessus de la page (portail) : il n'est jamais coupé par les
 * sections repliables de l'éditeur et s'ouvre vers le haut s'il manque de place en bas.
 */
const MONTHS = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.']
const MONTH_ROOTS = ['jan', 'fev', 'mar', 'avr', 'mai', 'juin', 'juil', 'aou', 'sep', 'oct', 'nov', 'dec']
export const PRESENT_LABEL = 'Présent'
const POP_WIDTH = 284
const POP_HEIGHT = 300

const normalize = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Lit une valeur existante (« janv 2023 », « 03/2023 », « 2023 »…) pour présélectionner le calendrier.
export function parseCvDate(value) {
  const text = normalize(value)
  const year = Number(text.match(/(19|20)\d{2}/)?.[0]) || null
  let month = null
  const numeric = text.match(/\b(0?[1-9]|1[0-2])[/.-](19|20)\d{2}/)
  if (numeric) month = Number(numeric[1]) - 1
  else {
    // « juil » et « juin » avant « jan » : on teste les racines les plus longues d'abord.
    const order = MONTH_ROOTS.map((root, index) => ({ root, index })).sort((a, b) => b.root.length - a.root.length)
    month = order.find(({ root }) => new RegExp(`\\b${root}`).test(text))?.index ?? null
  }
  return { year, month }
}

export default function MonthYearPicker({ value, onChange, placeholder = 'Mois année', allowPresent = false, label }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const parsed = parseCvDate(value)
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(parsed.year || currentYear)
  const wrapRef = useRef(null)
  const popRef = useRef(null)
  const popoverId = useId()

  // Position du calendrier sous le champ (ou au-dessus s'il manque de place), dans l'écran.
  const place = useCallback(() => {
    const rect = wrapRef.current?.getBoundingClientRect()
    if (!rect) return
    const width = Math.min(POP_WIDTH, window.innerWidth - 16)
    const height = popRef.current?.offsetHeight || POP_HEIGHT
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
    const below = window.innerHeight - rect.bottom
    const top = below >= height + 12 || below >= rect.top ? rect.bottom + 8 : Math.max(8, rect.top - height - 8)
    setPos({ top, left, width })
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    setYear(parseCvDate(value).year || currentYear)
    place()
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // Une fois affiché, sa vraie hauteur est connue : on ajuste.
  useLayoutEffect(() => { if (open && pos) place() }, [open, Boolean(pos)]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (event) => {
      if (!wrapRef.current?.contains(event.target) && !popRef.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, place])

  const choose = (next) => { onChange(next); setOpen(false) }
  const present = normalize(value)
  const isPresent = present.startsWith('present') || present.includes('aujourd') || present.includes('en cours')

  const popover = open && (
    <div
      ref={popRef}
      id={popoverId}
      className="myp-pop"
      style={pos ? { top: pos.top, left: pos.left, width: pos.width } : { visibility: 'hidden' }}
      role="dialog"
      aria-label="Choisir le mois et l’année"
    >
      <div className="myp-head">
        <button type="button" className="myp-nav" onClick={() => setYear((y) => y - 1)} aria-label="Année précédente"><ChevronLeft size={18} /></button>
        <button type="button" className="myp-year" onClick={() => choose(String(year))} title="Garder l’année seule">{year}</button>
        <button type="button" className="myp-nav" onClick={() => setYear((y) => Math.min(currentYear + 6, y + 1))} aria-label="Année suivante"><ChevronRight size={18} /></button>
      </div>

      <div className="myp-grid">
        {MONTHS.map((month, index) => {
          const selected = parsed.year === year && parsed.month === index
          const isNow = year === currentYear && index === new Date().getMonth()
          return (
            <button
              key={month}
              type="button"
              className={`myp-month${selected ? ' is-selected' : ''}${isNow ? ' is-now' : ''}`}
              onClick={() => choose(`${month} ${year}`)}
              aria-pressed={selected}
            >
              {month.replace('.', '')}
            </button>
          )
        })}
      </div>

      <div className="myp-foot">
        <button type="button" className="myp-chip" onClick={() => choose(String(year))}>Année seule</button>
        {allowPresent && (
          <button type="button" className={`myp-chip myp-chip--present${isPresent ? ' is-selected' : ''}`} onClick={() => choose(PRESENT_LABEL)}>En cours</button>
        )}
        {value && (
          <button type="button" className="myp-chip myp-chip--clear" onClick={() => choose('')} aria-label="Effacer la date"><X size={13} aria-hidden="true" /> Effacer</button>
        )}
      </div>
    </div>
  )

  return (
    <div className="myp" ref={wrapRef}>
      <div className="myp-field">
        <input
          type="text"
          className="input-field myp-input"
          value={value || ''}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? popoverId : undefined}
          autoComplete="off"
        />
        <button type="button" className="myp-toggle" onClick={() => setOpen((state) => !state)} aria-label={`Ouvrir le calendrier${label ? ` : ${label}` : ''}`} tabIndex={-1}>
          <CalendarDays size={17} aria-hidden="true" />
        </button>
      </div>
      {popover && createPortal(popover, document.body)}
    </div>
  )
}
