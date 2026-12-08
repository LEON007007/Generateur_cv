import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, ChevronDown, Loader2, LockOpen, RefreshCw, Search, ShieldCheck, Trash2, X } from 'lucide-react'
import { adminAction, listAdminUsers } from '../../controllers/adminController'
import { PERIOD_FILTERS, SORTS, STATUS_FILTERS, activityLevel, countByStatus, filterAdminUsers } from '../../models/adminFilters'
import AppDialog from '../components/AppDialog'
import '../styles/admin.css'

const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
const fullDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
const UNITS = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]
const ACTIVITY_LABEL = { hot: 'Actif ces dernières 24 h', warm: 'Actif cette semaine', cold: 'Inactif depuis plus de 7 jours' }

function sinceText(at) {
  if (!at) return 'jamais'
  const seconds = (at - Date.now()) / 1000
  const unit = UNITS.find(([, size]) => Math.abs(seconds) >= size)
  return unit ? relative.format(Math.round(seconds / unit[1]), unit[0]) : 'à l’instant'
}

// « il y a 2 heures », « hier »… ; la date exacte reste lisible au survol.
function Since({ at }) {
  if (!at) return <span className="admin-muted">Jamais</span>
  return <time dateTime={new Date(at).toISOString()} title={fullDate.format(at)}>{sinceText(at)}</time>
}

const displayName = (user) => user.name || user.email || user.id

function Status({ user }) {
  if (user.isAdmin) return <span className="admin-status admin-status--admin"><ShieldCheck size={13} aria-hidden="true" /> Admin</span>
  if (user.banned) return <span className="admin-status admin-status--banned"><Ban size={13} aria-hidden="true" /> Bloqué</span>
  return <span className="admin-status">Actif</span>
}

function UserDetails({ user }) {
  return (
    <dl className="admin-details">
      <div><dt>Inscription</dt><dd>{fullDate.format(user.createdAt)}</dd></div>
      <div><dt>Dernière connexion</dt><dd>{user.lastSignInAt ? fullDate.format(user.lastSignInAt) : 'Jamais connecté'}</dd></div>
      <div><dt>Dernière activité</dt><dd>{user.lastActiveAt ? fullDate.format(user.lastActiveAt) : 'Aucune'}</dd></div>
      <div><dt>E-mail</dt><dd>{user.email || '—'}</dd></div>
      <div className="admin-details-id"><dt>Identifiant</dt><dd>{user.id}</dd></div>
    </dl>
  )
}

export default function Admin() {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('activity')
  const [status, setStatus] = useState('all')
  const [period, setPeriod] = useState('any')
  const [openId, setOpenId] = useState('')
  const [list, setList] = useState({ total: 0, users: [], loading: true, error: '', forbidden: false })
  const [busyId, setBusyId] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingDelete, setPendingDelete] = useState(null)

  // Seule la dernière demande lancée s'affiche (une réponse plus lente ne l'écrase pas).
  const latestRef = React.useRef(0)
  const load = useCallback(async ({ offset = 0, search = '', order = 'activity' } = {}) => {
    const requestId = ++latestRef.current
    setList((current) => ({ ...current, loading: true, error: '' }))
    try {
      const page = await listAdminUsers({ offset, query: search, sort: order })
      if (requestId !== latestRef.current) return
      setList((current) => ({
        total: page.total,
        users: offset ? [...current.users, ...page.users] : page.users,
        loading: false, error: '', forbidden: false
      }))
    } catch (error) {
      if (requestId !== latestRef.current) return
      setList((current) => ({ ...current, loading: false, error: error.message, forbidden: error.status === 403 }))
    }
  }, [])

  // Recherche et tri côté serveur, lancés quand la saisie s'arrête.
  useEffect(() => {
    const timer = window.setTimeout(() => load({ search: query, order: sort }), query ? 350 : 0)
    return () => window.clearTimeout(timer)
  }, [query, sort, load])

  // shortcut: statut et période filtrent les inscrits chargés (100 par page) ; filtrer côté Clerk au-delà de quelques centaines.
  const counts = useMemo(() => countByStatus(list.users), [list.users])
  const shown = useMemo(() => filterAdminUsers(list.users, { status, period }), [list.users, status, period])
  const filtered = status !== 'all' || period !== 'any' || query.trim() !== ''

  const resetFilters = () => { setQuery(''); setStatus('all'); setPeriod('any') }

  const act = async (action, user) => {
    setBusyId(user.id)
    setNotice('')
    try {
      const updated = await adminAction(action, user.id)
      if (action === 'delete') {
        setList((current) => ({ ...current, total: current.total - 1, users: current.users.filter((item) => item.id !== user.id) }))
        setNotice(`Compte de ${displayName(user)} supprimé.`)
      } else {
        setList((current) => ({ ...current, users: current.users.map((item) => (item.id === user.id ? updated : item)) }))
        setNotice(action === 'ban' ? `${displayName(user)} est bloqué.` : `${displayName(user)} est débloqué.`)
      }
    } catch (error) {
      setNotice(error.message)
    } finally {
      setBusyId('')
    }
  }

  const confirmDelete = async () => {
    const user = pendingDelete
    await act('delete', user)
    setPendingDelete(null)
  }

  if (list.forbidden) {
    return (
      <main className="admin-page" aria-labelledby="admin-title">
        <h1 id="admin-title" className="mission-display">Administration</h1>
        <p className="admin-empty" role="alert">Page réservée à l’administration. <Link to="/parametres">Retour aux paramètres</Link></p>
      </main>
    )
  }

  return (
    <main className="admin-page" aria-labelledby="admin-title">
      <header className="admin-header">
        <div>
          <p className="mycv-eyebrow"><ShieldCheck size={15} aria-hidden="true" /> Administration</p>
          <h1 id="admin-title" className="mission-display">Registre des inscrits</h1>
          <p className="admin-lede">Qui s’est inscrit, qui revient, qui a décroché. Ouvrez une fiche pour voir les dates exactes.</p>
        </div>
        <p className="admin-count" aria-live="polite">
          <strong>{list.total}</strong> {list.total > 1 ? 'inscrits' : 'inscrit'}
        </p>
      </header>

      <div className="admin-tabs" role="group" aria-label="Filtrer par statut">
        {STATUS_FILTERS.map((tab) => (
          <button key={tab.id} type="button" aria-pressed={status === tab.id}
            className={`admin-tab${status === tab.id ? ' is-active' : ''}`} onClick={() => setStatus(tab.id)}>
            {tab.label} <span className="admin-tab-count">{counts[tab.id] ?? 0}</span>
          </button>
        ))}
      </div>

      <section className="admin-sheet" aria-label="Liste des inscrits">
        <div className="admin-toolbar">
          <label className="admin-search">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Rechercher un utilisateur</span>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nom ou e-mail" />
          </label>
          <label className="admin-select">
            <span>Dernière connexion</span>
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              {PERIOD_FILTERS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <label className="admin-select">
            <span>Trier par</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)}>
              {SORTS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => load({ search: query, order: sort })} disabled={list.loading}>
            <RefreshCw size={14} className={list.loading ? 'spin-animate' : ''} aria-hidden="true" /> Actualiser
          </button>
        </div>

        <div className="admin-summary" aria-live="polite">
          <span>
            {shown.length} {shown.length > 1 ? 'utilisateurs affichés' : 'utilisateur affiché'}
            {list.users.length < list.total && ` · ${list.users.length} chargés sur ${list.total}`}
          </span>
          {filtered && (
            <button type="button" className="admin-reset" onClick={resetFilters}><X size={13} aria-hidden="true" /> Effacer les filtres</button>
          )}
          <span className="admin-legend" aria-hidden="true">
            <i className="admin-dot admin-dot--hot" /> 24 h <i className="admin-dot admin-dot--warm" /> 7 j <i className="admin-dot admin-dot--cold" /> plus
          </span>
        </div>

        {notice && <p className="mycv-notice" role="status">{notice}</p>}
        {list.error && <p className="mycv-error" role="alert">{list.error}</p>}

        <ul className="admin-list" aria-busy={list.loading}>
          {shown.map((user) => {
            const level = activityLevel(user.lastActiveAt)
            const open = openId === user.id
            return (
              <li key={user.id} className={`admin-card${user.banned ? ' is-banned' : ''}${open ? ' is-open' : ''}`}>
                <div className="admin-card-main">
                  <button type="button" className="admin-user" aria-expanded={open} onClick={() => setOpenId(open ? '' : user.id)}>
                    <span className="admin-avatar">
                      {user.imageUrl ? <img src={user.imageUrl} alt="" /> : <span aria-hidden="true">{displayName(user).charAt(0).toUpperCase()}</span>}
                      <i className={`admin-dot admin-dot--${level}`} title={ACTIVITY_LABEL[level]} />
                    </span>
                    <span className="admin-user-text">
                      <span className="admin-name">{user.name || 'Sans nom'}</span>
                      <span className="admin-email">{user.email}</span>
                      <span className="admin-desc">
                        Inscrit {sinceText(user.createdAt)} · {user.lastSignInAt ? `connecté ${sinceText(user.lastSignInAt)}` : 'jamais connecté'}
                      </span>
                    </span>
                    <ChevronDown size={16} className="admin-chevron" aria-hidden="true" />
                  </button>
                  <span className="admin-cell" data-label="Dernière connexion"><Since at={user.lastSignInAt} /></span>
                  <span className="admin-cell" data-label="Dernière activité"><Since at={user.lastActiveAt} /></span>
                  <span className="admin-cell" data-label="Statut"><Status user={user} /></span>
                  <span className="admin-actions">
                    {!user.isAdmin && (
                      <>
                        <button type="button" className="app-btn app-btn--ghost app-btn--sm" disabled={busyId === user.id}
                          onClick={() => act(user.banned ? 'unban' : 'ban', user)}>
                          {busyId === user.id ? <Loader2 size={14} className="spin-animate" aria-hidden="true" />
                            : user.banned ? <LockOpen size={14} aria-hidden="true" /> : <Ban size={14} aria-hidden="true" />}
                          {user.banned ? 'Débloquer' : 'Bloquer'}
                        </button>
                        <button type="button" className="mycv-icon-btn mycv-icon-btn--danger" disabled={busyId === user.id}
                          onClick={() => setPendingDelete(user)} title="Supprimer le compte">
                          <Trash2 size={16} aria-hidden="true" /><span className="sr-only">Supprimer le compte de {displayName(user)}</span>
                        </button>
                      </>
                    )}
                  </span>
                </div>
                {open && <UserDetails user={user} />}
              </li>
            )
          })}
        </ul>

        {!list.loading && !list.error && !shown.length && (
          <div className="admin-empty">
            <p>{filtered ? 'Aucun inscrit ne correspond à ces filtres.' : 'Aucun inscrit pour le moment.'}</p>
            {filtered && <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={resetFilters}>Effacer les filtres</button>}
          </div>
        )}

        {list.loading && <p className="admin-muted admin-loading"><Loader2 size={16} className="spin-animate" aria-hidden="true" /> Chargement…</p>}
        {!list.loading && list.users.length < list.total && (
          <button type="button" className="app-btn app-btn--ghost admin-more" onClick={() => load({ offset: list.users.length, search: query, order: sort })}>
            Charger plus ({list.total - list.users.length} restants)
          </button>
        )}
      </section>

      {pendingDelete && (
        <AppDialog
          title={`Supprimer le compte de ${displayName(pendingDelete)} ?`}
          description="Son compte, ses CV, lettres, candidatures, e-mails envoyés et images seront supprimés. Cette action est irréversible."
          onClose={() => setPendingDelete(null)}
          busy={busyId === pendingDelete.id}
          footer={(
            <>
              <button type="button" className="app-btn app-btn--ghost" data-autofocus onClick={() => setPendingDelete(null)} disabled={busyId === pendingDelete.id}>Annuler</button>
              <button type="button" className="app-btn app-btn--danger" onClick={confirmDelete} disabled={busyId === pendingDelete.id}>
                {busyId === pendingDelete.id ? <Loader2 size={16} className="spin-animate" /> : <Trash2 size={16} />} Supprimer définitivement
              </button>
            </>
          )}
        >
          <p className="admin-muted">{pendingDelete.email}</p>
        </AppDialog>
      )}
    </main>
  )
}
