import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, Loader2, LockOpen, RefreshCw, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { adminAction, listAdminUsers } from '../../controllers/adminController'
import AppDialog from '../components/AppDialog'
import '../styles/admin.css'

const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
const fullDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
const UNITS = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]

// « il y a 2 heures », « hier »… ; la date exacte reste lisible au survol.
function Since({ at }) {
  if (!at) return <span className="admin-muted">Jamais</span>
  const seconds = (at - Date.now()) / 1000
  const unit = UNITS.find(([, size]) => Math.abs(seconds) >= size)
  const label = unit ? relative.format(Math.round(seconds / unit[1]), unit[0]) : 'à l’instant'
  return <time dateTime={new Date(at).toISOString()} title={fullDate.format(at)}>{label}</time>
}

const displayName = (user) => user.name || user.email || user.id

function Status({ user }) {
  if (user.isAdmin) return <span className="admin-status admin-status--admin"><ShieldCheck size={13} aria-hidden="true" /> Admin</span>
  if (user.banned) return <span className="admin-status admin-status--banned"><Ban size={13} aria-hidden="true" /> Bloqué</span>
  return <span className="admin-status">Actif</span>
}

export default function Admin() {
  const [query, setQuery] = useState('')
  const [list, setList] = useState({ total: 0, users: [], loading: true, error: '', forbidden: false })
  const [busyId, setBusyId] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingDelete, setPendingDelete] = useState(null)

  // Seule la dernière recherche lancée s'affiche (une réponse plus lente ne l'écrase pas).
  const latestRef = React.useRef(0)
  const load = useCallback(async ({ offset = 0, search = '' } = {}) => {
    const requestId = ++latestRef.current
    setList((current) => ({ ...current, loading: true, error: '' }))
    try {
      const page = await listAdminUsers({ offset, query: search })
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

  // Recherche côté serveur, lancée quand la saisie s'arrête.
  useEffect(() => {
    const timer = window.setTimeout(() => load({ search: query }), query ? 350 : 0)
    return () => window.clearTimeout(timer)
  }, [query, load])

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
          <h1 id="admin-title" className="mission-display">Utilisateurs</h1>
        </div>
        <p className="admin-count" aria-live="polite">
          <strong>{list.total}</strong> {query.trim() ? (list.total > 1 ? 'résultats' : 'résultat') : (list.total > 1 ? 'inscrits' : 'inscrit')}
        </p>
      </header>

      <div className="admin-toolbar">
        <label className="admin-search">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Rechercher un utilisateur</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nom ou e-mail" />
        </label>
        <button type="button" className="app-btn app-btn--ghost app-btn--sm" onClick={() => load({ search: query })} disabled={list.loading}>
          <RefreshCw size={14} aria-hidden="true" /> Actualiser
        </button>
      </div>

      {notice && <p className="mycv-notice" role="status">{notice}</p>}
      {list.error && <p className="mycv-error" role="alert">{list.error}</p>}

      <div className="admin-table" role="table" aria-label="Utilisateurs inscrits" aria-busy={list.loading}>
        <div className="admin-row admin-row--head" role="row">
          <span role="columnheader">Utilisateur</span>
          <span role="columnheader">Inscription</span>
          <span role="columnheader">Dernière connexion</span>
          <span role="columnheader">Dernière activité</span>
          <span role="columnheader">Statut</span>
          <span role="columnheader"><span className="sr-only">Actions</span></span>
        </div>

        {list.users.map((user) => (
          <div key={user.id} className={`admin-row${user.banned ? ' is-banned' : ''}`} role="row">
            <span className="admin-user" role="cell">
              {user.imageUrl ? <img src={user.imageUrl} alt="" /> : <span className="admin-avatar-fallback" aria-hidden="true" />}
              <span>
                <span className="admin-name">{user.name || 'Sans nom'}</span>
                <span className="admin-email">{user.email}</span>
              </span>
            </span>
            <span role="cell" data-label="Inscription"><Since at={user.createdAt} /></span>
            <span role="cell" data-label="Connexion"><Since at={user.lastSignInAt} /></span>
            <span role="cell" data-label="Activité"><Since at={user.lastActiveAt} /></span>
            <span role="cell" data-label="Statut"><Status user={user} /></span>
            <span className="admin-actions" role="cell">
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
        ))}

        {!list.loading && !list.error && !list.users.length && (
          <p className="admin-empty">{query.trim() ? 'Aucun utilisateur ne correspond à cette recherche.' : 'Aucun inscrit pour le moment.'}</p>
        )}
      </div>

      {list.loading && <p className="admin-muted admin-loading"><Loader2 size={16} className="spin-animate" aria-hidden="true" /> Chargement…</p>}
      {!list.loading && list.users.length < list.total && (
        <button type="button" className="app-btn app-btn--ghost admin-more" onClick={() => load({ offset: list.users.length, search: query })}>
          Afficher plus ({list.total - list.users.length} restants)
        </button>
      )}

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
