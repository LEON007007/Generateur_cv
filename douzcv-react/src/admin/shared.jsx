import React, { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react'
import { getAdminData } from '../controllers/adminController'

export const SITE_URL = 'https://douzcv.olivieratangana3.workers.dev'

const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
export const fullDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
export const shortDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
export const number = new Intl.NumberFormat('fr-FR')
const UNITS = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]

/** « il y a 2 heures », « hier »… à partir d'un horodatage (ms) ou d'une date ISO. */
export function sinceText(at) {
  if (!at) return 'jamais'
  const time = typeof at === 'number' ? at : Date.parse(at)
  const seconds = (time - Date.now()) / 1000
  const unit = UNITS.find(([, size]) => Math.abs(seconds) >= size)
  return unit ? relative.format(Math.round(seconds / unit[1]), unit[0]) : 'à l’instant'
}

export function Since({ at, empty = 'Jamais' }) {
  if (!at) return <span className="adm-muted">{empty}</span>
  const time = typeof at === 'number' ? at : Date.parse(at)
  return <time dateTime={new Date(time).toISOString()} title={fullDate.format(time)}>{sinceText(time)}</time>
}

export const displayName = (user) => user?.name || user?.email || user?.id || ''

export function Avatar({ user, size = 36 }) {
  return (
    <span className="adm-avatar" style={{ width: size, height: size }}>
      {user.imageUrl ? <img src={user.imageUrl} alt="" /> : <span aria-hidden="true">{displayName(user).charAt(0).toUpperCase()}</span>}
    </span>
  )
}

/** En-tête de rubrique : titre, phrase d'aide et actions à droite. */
export function PageHeader({ title, lede, children }) {
  return (
    <header className="adm-page-head">
      <div>
        <h1 className="adm-title">{title}</h1>
        {lede && <p className="adm-lede">{lede}</p>}
      </div>
      {children && <div className="adm-page-actions">{children}</div>}
    </header>
  )
}

export function Panel({ title, aside, className = '', children }) {
  return (
    <section className={`adm-panel ${className}`} aria-label={typeof title === 'string' ? title : undefined}>
      {(title || aside) && (
        <div className="adm-panel-head">
          {title && <h2>{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}

export function RefreshButton({ onClick, loading }) {
  return (
    <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={onClick} disabled={loading}>
      <RefreshCw size={14} className={loading ? 'spin-animate' : ''} aria-hidden="true" /> Actualiser
    </button>
  )
}

export function Loading() {
  return <p className="adm-state"><Loader2 size={18} className="spin-animate" aria-hidden="true" /> Chargement…</p>
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="adm-state adm-state--error" role="alert">
      <AlertTriangle size={18} aria-hidden="true" />
      <span>{error}</span>
      {onRetry && <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={onRetry}>Réessayer</button>}
    </div>
  )
}

/**
 * Charge une rubrique de /api/admin/data. `period` : filtre de la vue d'ensemble.
 * `live` : relit les données toutes les 30 s (onglet visible) et au retour sur l'onglet.
 */
export function useAdminData(view, id, { period, live = false } = {}) {
  const [state, setState] = useState({ data: null, loading: true, error: '', updatedAt: null })
  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const data = await getAdminData(view, { ...(id ? { id } : {}), ...(period ? { period } : {}) })
      setState({ data, loading: false, error: '', updatedAt: new Date() })
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: error.message }))
    }
  }, [view, id, period])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!live) return undefined
    const refresh = () => { if (!document.hidden) load() }
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [live, load])
  return { ...state, reload: load, setData: (update) => setState((current) => ({ ...current, data: update(current.data) })) }
}

/** Barres horizontales : [{ label, value, color? }], triées par l'appelant. */
export function BarList({ items, empty = 'Aucune donnée.' }) {
  const max = Math.max(1, ...items.map((item) => item.value))
  if (!items.length) return <p className="adm-muted adm-empty-line">{empty}</p>
  return (
    <ul className="adm-bars">
      {items.map((item) => (
        <li key={item.label}>
          <span className="adm-bars-label">{item.label}</span>
          <span className="adm-bars-track" aria-hidden="true">
            <i style={{ width: `${(item.value / max) * 100}%`, background: item.color }} />
          </span>
          <span className="adm-bars-value">{number.format(item.value)}</span>
        </li>
      ))}
    </ul>
  )
}
